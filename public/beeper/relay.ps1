# We The Free Labs <-> Beeper helper (Chats), for Windows. Runs where Beeper
# Desktop is open, every minute from a Scheduled Task ("WTF Hub Beeper"),
# with Windows' own PowerShell: nothing to install.
#
# Each run: reads Beeper's chat list, sends it to the Hub, fetches recent
# messages for chats you keep (organisers, local team, WTF team), and sends
# replies written in the Hub. The Beeper token stays in Windows Credential
# Manager; the Hub only gets chat titles (and messages for kept chats).
#
# Installed by /beeper/install.ps1. Remove with (in PowerShell):
#   $env:WTF_LINK='uninstall'; irm https://we-the-free-labs.vercel.app/beeper/install.ps1 | iex

$VERSION = "2026-12-09a-win"
$DIR = Join-Path $env:LOCALAPPDATA "WTF Hub"
$BEEPER_URL = "http://127.0.0.1:23373"
$ErrorActionPreference = "Stop"
try {
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
} catch {}

# Windows Credential Manager (Generic credential "WTF Hub Beeper").
if (-not ('WtfCred' -as [type])) {
  Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class WtfCred {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  struct CREDENTIAL {
    public int Flags; public int Type; public string TargetName; public string Comment;
    public System.Runtime.InteropServices.ComTypes.FILETIME LastWritten;
    public int CredentialBlobSize; public IntPtr CredentialBlob; public int Persist;
    public int AttributeCount; public IntPtr Attributes; public string TargetAlias; public string UserName;
  }
  [DllImport("advapi32.dll", EntryPoint = "CredReadW", SetLastError = true, CharSet = CharSet.Unicode)]
  static extern bool CredRead(string target, int type, int flags, out IntPtr cred);
  [DllImport("advapi32.dll", EntryPoint = "CredWriteW", SetLastError = true, CharSet = CharSet.Unicode)]
  static extern bool CredWrite(ref CREDENTIAL cred, int flags);
  [DllImport("advapi32.dll", EntryPoint = "CredDeleteW", SetLastError = true, CharSet = CharSet.Unicode)]
  static extern bool CredDelete(string target, int type, int flags);
  [DllImport("advapi32.dll")]
  static extern void CredFree(IntPtr p);
  public static string Read(string target) {
    IntPtr p;
    if (!CredRead(target, 1, 0, out p)) return null;
    try {
      CREDENTIAL c = (CREDENTIAL)Marshal.PtrToStructure(p, typeof(CREDENTIAL));
      if (c.CredentialBlobSize == 0) return "";
      return Marshal.PtrToStringUni(c.CredentialBlob, c.CredentialBlobSize / 2);
    } finally { CredFree(p); }
  }
  public static bool Write(string target, string user, string secret) {
    byte[] bytes = Encoding.Unicode.GetBytes(secret);
    CREDENTIAL c = new CREDENTIAL();
    c.Type = 1; c.TargetName = target; c.UserName = user; c.Persist = 2;
    c.CredentialBlobSize = bytes.Length;
    c.CredentialBlob = Marshal.AllocCoTaskMem(bytes.Length);
    try {
      Marshal.Copy(bytes, 0, c.CredentialBlob, bytes.Length);
      return CredWrite(ref c, 0);
    } finally { Marshal.FreeCoTaskMem(c.CredentialBlob); }
  }
  public static bool Delete(string target) { return CredDelete(target, 1, 0); }
}
"@
}

# A photo as base64 JPEG, at most 1000 px, or $null.
function Get-PhotoB64($a, $token) {
  try {
    Add-Type -AssemblyName System.Drawing
    $src = [string]$a.srcURL
    $bytes = $null
    if ($src -match '^file://') {
      $bytes = [IO.File]::ReadAllBytes([Uri]::new($src).LocalPath)
    } else {
      $url = [string]$a.id; if (-not $url) { $url = $src }
      if (-not $url) { return $null }
      if ($url -match '^(mxc|localmxc|file):') { $url = $BEEPER_URL + "/v1/assets/serve?url=" + [Uri]::EscapeDataString($url) }
      $wc = New-Object System.Net.WebClient
      if ($url.StartsWith("http://127.0.0.1")) { $wc.Proxy = $null; $wc.Headers.Add("Authorization", "Bearer " + $token) }
      $bytes = $wc.DownloadData($url)
    }
    $ms = New-Object IO.MemoryStream(,$bytes)
    $img = [System.Drawing.Image]::FromStream($ms)
    $scale = [Math]::Min(1.0, 1000.0 / [Math]::Max($img.Width, $img.Height))
    $w = [int]([Math]::Max(1, $img.Width * $scale)); $h = [int]([Math]::Max(1, $img.Height * $scale))
    $bmp = New-Object System.Drawing.Bitmap($w, $h)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.DrawImage($img, 0, 0, $w, $h)
    $codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq "image/jpeg" }
    $ep = New-Object System.Drawing.Imaging.EncoderParameters(1)
    $ep.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, [long]70)
    $out = New-Object IO.MemoryStream
    $bmp.Save($out, $codec, $ep)
    $g.Dispose(); $bmp.Dispose(); $img.Dispose()
    $b64 = [Convert]::ToBase64String($out.ToArray())
    if ($b64.Length -gt 0 -and $b64.Length -le 600000) { return $b64 } else { return $null }
  } catch { return $null }
}

# One HTTP request. Returns @{ status; text } (status 0 = couldn't connect).
function Invoke-Http($method, $url, $headers, $body) {
  try {
    $req = [System.Net.HttpWebRequest]::Create($url)
    $req.Method = $method
    $req.Timeout = 25000
    $req.ReadWriteTimeout = 25000
    if ($url.StartsWith("http://127.0.0.1")) { $req.Proxy = $null }
    foreach ($k in $headers.Keys) {
      if ($k -eq "Content-Type") { $req.ContentType = $headers[$k] } else { $req.Headers.Add($k, $headers[$k]) }
    }
    if ($null -ne $body) {
      $bytes = [Text.Encoding]::UTF8.GetBytes(($body | ConvertTo-Json -Depth 10 -Compress))
      $req.ContentLength = $bytes.Length
      $s = $req.GetRequestStream()
      $s.Write($bytes, 0, $bytes.Length)
      $s.Close()
    }
    $resp = $null
    try {
      $resp = $req.GetResponse()
    } catch {
      $ex = $_.Exception
      while ($ex -and -not ($ex -is [System.Net.WebException])) { $ex = $ex.InnerException }
      if ($ex -and $ex.Response) { $resp = $ex.Response } else { throw }
    }
    $reader = New-Object System.IO.StreamReader($resp.GetResponseStream(), [Text.Encoding]::UTF8)
    $text = $reader.ReadToEnd()
    $reader.Close()
    $status = [int]$resp.StatusCode
    $resp.Close()
    return @{ status = $status; text = $text }
  } catch {
    return @{ status = 0; text = [string]$_.Exception.Message }
  }
}

# Reactions as @{ key = "😂"; n = 5 } (custom emoji pictures are left off).
function Get-Reactions($m) {
  $counts = [ordered]@{}
  foreach ($r in @($m.reactions)) {
    if (-not $r) { continue }
    $k = [string]$r.reactionKey
    if (-not $k -or $r.imgURL -or $k -match '^(mxc|https?):' -or $k.Length -gt 16) { continue }
    if ($counts.Contains($k)) { $counts[$k]++ } else { $counts[$k] = 1 }
  }
  foreach ($k in $counts.Keys) { @{ key = $k; n = $counts[$k] } }
}

function Get-Attachments($m, $chatID, $photos) {
  $idx = 0
  foreach ($a in @($m.attachments)) {
    if (-not $a) { continue }
    if ($a.type -eq "img" -and -not $a.isVoiceNote) { [void]$photos.Add(@{ chatID = $chatID; id = $m.id; idx = $idx; a = $a }) }
    $w = $null; $h = $null
    if ($a.size) { $w = $a.size.width; $h = $a.size.height }
    @{ type = $a.type; name = $a.fileName; w = $w; h = $h; gif = [bool]$a.isGif; sticker = [bool]$a.isSticker }
    $idx++
  }
}

# Community stats (0295): same as countStats in relay.js. Only each message's
# id, time and sender id go to the Hub, never the text.
function Get-Ms($t) {
  if ($null -eq $t) { return 0 }
  try {
    if ($t -is [DateTime]) { return [DateTimeOffset]::new($t.ToUniversalTime()).ToUnixTimeMilliseconds() }
    return [DateTimeOffset]::Parse([string]$t, [Globalization.CultureInfo]::InvariantCulture).ToUnixTimeMilliseconds()
  } catch { return 0 }
}
function Get-Iso($t) {
  if ($t -is [DateTime]) { return $t.ToUniversalTime().ToString("o") }
  return [string]$t
}
function Invoke-CountStats($hub, $beeper, $link) {
  try { $want = & $hub "beeper_stats_want" @{ p_token = $link } } catch { return }
  if (-not $want -or -not @($want).Count) { return }
  $script:statPages = 0
  $maxPages = 8
  $rows = New-Object System.Collections.ArrayList
  $done = New-Object System.Collections.ArrayList
  $get = {
    param($chat, $cursor)
    $script:statPages++
    $path = "/v1/chats/" + [Uri]::EscapeDataString($chat) + "/messages"
    if ($cursor) { $path += "?cursor=" + [Uri]::EscapeDataString($cursor) + "&direction=before" }
    $r = & $beeper "GET" $path $null
    if ($null -eq $r) { $r = @{ items = @(); hasMore = $false; oldestCursor = $null } }
    return $r
  }
  foreach ($w in @($want)) {
    if ($script:statPages -ge $maxPages) { break }
    $d = @{ chat = $w.chat; newest = $null }
    $newestMs = 0
    $since = Get-Ms $w.since
    $until = Get-Ms $w.until
    $add = {
      param($items, $from)
      $oldest = [double]::MaxValue
      foreach ($m in @($items)) {
        if ($null -eq $m) { continue }
        $t = Get-Ms $m.timestamp
        if (-not $t) { continue }
        if ($t -lt $oldest) { $oldest = $t }
        if ($t -lt $from -or $m.isHidden -or $m.isDeleted) { continue }
        $sid = $null; if ($m.senderID) { $sid = [string]$m.senderID }
        [void]$rows.Add(@{ c = $w.chat; id = [string]$m.id; t = (Get-Iso $m.timestamp); s = $sid; me = [bool]$m.isSender })
        if ($t -gt $script:newestMs) { $script:newestMs = $t; $d.newest = (Get-Iso $m.timestamp) }
      }
      return $oldest
    }
    $script:newestMs = 0
    try {
      $cursor = $null
      $reached = $false
      for ($i = 0; $i -lt 3 -and $script:statPages -lt $maxPages; $i++) {
        $page = & $get $w.chat $cursor
        $oldest = & $add $page.items $since
        $cursor = $page.oldestCursor
        if ($oldest -le $since -or -not $page.hasMore -or -not $cursor) { $reached = $true; break }
      }
      if (-not $reached -and $cursor) {
        $d.reback = $true
        $d.cursor = $cursor
      } elseif ($w.back -and $script:statPages -lt $maxPages) {
        $bc = $w.cursor
        for ($j = 0; $j -lt 4 -and $script:statPages -lt $maxPages; $j++) {
          $p = & $get $w.chat $bc
          $old = & $add $p.items $until
          if ($p.oldestCursor) { $bc = $p.oldestCursor }
          if ($old -lt $until -or -not $p.hasMore -or -not $p.oldestCursor) { $d.backDone = $true; break }
        }
        $d.cursor = $bc
      }
    } catch {}
    [void]$done.Add($d)
  }
  $k = 0
  do {
    $n = [Math]::Min(500, $rows.Count - $k)
    $chunk = @(); if ($n -gt 0) { $chunk = $rows.GetRange($k, $n).ToArray() }
    $last = ($k + 500 -ge $rows.Count)
    $doneArg = @(); if ($last) { $doneArg = $done.ToArray() }
    & $hub "beeper_stats_save" @{ p_token = $link; p_rows = $chunk; p_done = $doneArg } | Out-Null
    $k += 500
  } while ($k -lt $rows.Count)
}

function Main {
  $configPath = Join-Path $DIR "config.json"
  if (-not (Test-Path $configPath)) { return "No config: run the installer again." }
  $config = Get-Content $configPath -Raw -Encoding UTF8 | ConvertFrom-Json
  if (-not $config.link) { return "No config: run the installer again." }

  $hub = {
    param($fn, $fnArgs)
    $r = Invoke-Http "POST" ($config.supabaseUrl + "/rest/v1/rpc/" + $fn) @{ "apikey" = $config.key; "Content-Type" = "application/json" } $fnArgs
    if ($r.status -lt 200 -or $r.status -ge 300) {
      $t = $r.text; if ($t.Length -gt 200) { $t = $t.Substring(0, 200) }
      throw ("Hub " + $r.status + ": " + $t)
    }
    if ($r.text) { return ($r.text | ConvertFrom-Json) } else { return $null }
  }

  $token = [WtfCred]::Read("WTF Hub Beeper")
  if (-not $token) {
    & $hub "beeper_status" @{ p_token = $config.link; p_ok = $false; p_error = "No Beeper token saved on this computer. Run the installer again." } | Out-Null
    return "no token"
  }
  $auth = @{ "Authorization" = "Bearer " + $token; "Content-Type" = "application/json" }
  $beeper = {
    param($method, $path, $body)
    $r = Invoke-Http $method ($BEEPER_URL + $path) $auth $body
    if ($r.status -eq 0) { throw "Beeper isn't open (or its API is off)." }
    if ($r.status -eq 401 -or $r.status -eq 403) { throw ("Beeper said the token isn't allowed (" + $r.status + ").") }
    if ($r.status -lt 200 -or $r.status -ge 300) {
      $t = $r.text; if ($t.Length -gt 200) { $t = $t.Substring(0, 200) }
      throw ("Beeper " + $r.status + ": " + $t)
    }
    if ($r.text) { return ($r.text | ConvertFrom-Json) } else { return $null }
  }

  $chats = New-Object System.Collections.ArrayList
  try {
    $list = & $beeper "GET" "/v1/chats?limit=100" $null
    foreach ($c in @($list.items)) {
      if ($null -eq $c -or $c.merge) { continue } # merged chats hold no messages
      $p = $c.preview
      $preview = $null
      if ($p) {
        $ptext = $p.text
        if (-not $ptext) { if ($p.attachments -and @($p.attachments).Count) { $ptext = "📎 Attachment" } else { $ptext = "" } }
        $preview = @{ text = $ptext; isSender = [bool]$p.isSender; timestamp = $p.timestamp }
      }
      $unread = 0; if ($c.unreadCount) { $unread = $c.unreadCount }
      # Group members for @-tagging from the Hub (ids as in matrix.to mentions).
      $people = New-Object System.Collections.ArrayList
      if ($c.participants) {
        foreach ($u in @($c.participants.items)) {
          if ($null -eq $u -or -not $u.id -or $u.isSelf) { continue }
          $n = $u.fullName; if (-not $n) { $n = $u.username }
          if ($n) { [void]$people.Add(@{ id = $u.id; name = $n }) }
        }
      }
      [void]$chats.Add(@{
          id = $c.id; accountID = $c.accountID; network = $c.network; title = $c.title; type = $c.type
          lastActivity = $c.lastActivity; unreadCount = $unread; preview = $preview
          participants = $people.ToArray()
        })
    }
  } catch {
    $msg = [string]$_.Exception.Message
    & $hub "beeper_status" @{ p_token = $config.link; p_ok = $false; p_error = $msg } | Out-Null
    return $msg
  }
  & $hub "beeper_status" @{ p_token = $config.link; p_ok = $true; p_error = $null } | Out-Null

  $fetched = @{}
  $photos = New-Object System.Collections.ArrayList
  $pChats = $chats
  $pMessages = New-Object System.Collections.ArrayList
  $pSent = New-Object System.Collections.ArrayList
  for ($round = 0; $round -lt 4; $round++) {
    $res = & $hub "beeper_sync" @{
      p_token = $config.link; p_version = $VERSION
      p_chats = $pChats.ToArray(); p_messages = $pMessages.ToArray(); p_sent = $pSent.ToArray()
    }
    $pChats = New-Object System.Collections.ArrayList
    $pMessages = New-Object System.Collections.ArrayList
    $pSent = New-Object System.Collections.ArrayList

    foreach ($o in @($res.outbox)) {
      if ($null -eq $o) { continue }
      try {
        $msg = @{}
        if ($o.body) { $msg.text = $o.body }
        if ($o.image) {
          $name = if ($o.imageName) { $o.imageName } else { "photo.jpg" }
          $up = & $beeper "POST" "/v1/assets/upload/base64" @{ content = $o.image; fileName = $name; mimeType = "image/jpeg" }
          if (-not $up.uploadID) { throw $(if ($up.error) { $up.error } else { "Beeper couldn't take the photo." }) }
          $msg.attachment = @{ uploadID = $up.uploadID; type = "image" }
        }
        & $beeper "POST" ("/v1/chats/" + [Uri]::EscapeDataString($o.chat) + "/messages") $msg | Out-Null
        [void]$pSent.Add(@{ id = $o.id; ok = $true })
      } catch {
        [void]$pSent.Add(@{ id = $o.id; ok = $false; error = [string]$_.Exception.Message })
      }
    }

    foreach ($chatID in @($res.want)) {
      if ($null -eq $chatID -or $fetched.ContainsKey($chatID)) { continue }
      $fetched[$chatID] = $true
      # Sender names by Beeper id (Discord gives raw ids as senderName).
      $names = @{}
      foreach ($c in $chats) {
        if ($c.id -eq $chatID) { foreach ($u in @($c.participants)) { if ($u) { $names[$u.id] = $u.name } } }
      }
      try {
        $full = & $beeper "GET" ("/v1/chats/" + [Uri]::EscapeDataString($chatID) + "?maxParticipantCount=-1") $null
        if ($full.participants) {
          foreach ($u in @($full.participants.items)) {
            if ($u -and $u.id) { $n = $u.fullName; if (-not $n) { $n = $u.username }; if ($n) { $names[$u.id] = $n } }
          }
        }
      } catch {}
      try {
        $page = & $beeper "GET" ("/v1/chats/" + [Uri]::EscapeDataString($chatID) + "/messages") $null
        $msgs = @($page.items | Where-Object { $_ -and -not $_.isHidden -and -not $_.isDeleted } | Sort-Object { [string]$_.timestamp } -Descending | Select-Object -First 30)
        foreach ($m in $msgs) {
          $sn = $m.senderName
          if ((-not $sn -or $sn -match '^@\S+:\S+$') -and $m.senderID -and $names.ContainsKey($m.senderID)) { $sn = $names[$m.senderID] }
          [void]$pMessages.Add(@{
              chatID = $chatID; id = $m.id; senderName = $sn; isSender = [bool]$m.isSender
              text = $m.text; hasAttachment = [bool]($m.attachments -and @($m.attachments).Count)
              timestamp = $m.timestamp
              replyTo = $m.linkedMessageID
              reactions = @(Get-Reactions $m)
              attachments = @(Get-Attachments $m $chatID $photos)
            })
        }
      } catch {}
    }

    if ($pSent.Count -eq 0 -and $pMessages.Count -eq 0) { break }
  }

  # Photos: a small copy of each so they show in the Hub. A few per run;
  # ones already sent are remembered.
  $donePath = Join-Path $DIR "photos-sent.json"
  $done = @{}
  if (Test-Path $donePath) {
    try { (Get-Content $donePath -Raw -Encoding UTF8 | ConvertFrom-Json).PSObject.Properties | ForEach-Object { $done[$_.Name] = 1 } } catch {}
  }
  $sentNow = 0
  for ($i = $photos.Count - 1; $i -ge 0 -and $sentNow -lt 6; $i--) {
    $ph = $photos[$i]
    $key = $ph.chatID + "|" + $ph.id + "|" + $ph.idx
    if ($done.ContainsKey($key)) { continue }
    $data = Get-PhotoB64 $ph.a $token
    if (-not $data) { $done[$key] = 1; continue }
    try {
      & $hub "beeper_save_media" @{ p_token = $config.link; p_media = @(@{ chatID = $ph.chatID; id = $ph.id; idx = $ph.idx; mime = "image/jpeg"; data = $data }) } | Out-Null
      $done[$key] = 1
      $sentNow++
    } catch { break }
  }
  if ($done.Count -gt 600) { $k = @($done.Keys | Select-Object -Last 400); $done = @{}; foreach ($x in $k) { $done[$x] = 1 } }
  try { Set-Content -Path $donePath -Value ($done | ConvertTo-Json -Compress) -Encoding UTF8 } catch {}
  try { Invoke-CountStats $hub $beeper $config.link } catch {}
  return "ok"
}

$result = ""
try { $result = Main } catch { $result = "error: " + $_.Exception.Message }
try {
  Set-Content -Path (Join-Path $DIR "last-run.txt") -Value ((Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ") + " " + $result) -Encoding UTF8
} catch {}
