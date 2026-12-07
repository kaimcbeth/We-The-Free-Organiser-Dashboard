# Movement Hub <-> Beeper helper (Chats), for Windows. Runs where Beeper
# Desktop is open, every minute from a Scheduled Task ("WTF Hub Beeper"),
# with Windows' own PowerShell: nothing to install.
#
# Each run: reads Beeper's chat list, sends it to the Hub, fetches recent
# messages for chats you keep (organisers, local team, WTF team), and sends
# replies written in the Hub. The Beeper token stays in Windows Credential
# Manager; the Hub only gets chat titles (and messages for kept chats).
#
# Installed by /beeper/install.ps1. Remove with (in PowerShell):
#   $env:WTF_LINK='uninstall'; irm https://wtf-movement-hub.vercel.app/beeper/install.ps1 | iex

$VERSION = "2026-12-08a-win"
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
        & $beeper "POST" ("/v1/chats/" + [Uri]::EscapeDataString($o.chat) + "/messages") @{ text = $o.body } | Out-Null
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
            })
        }
      } catch {}
    }

    if ($pSent.Count -eq 0 -and $pMessages.Count -eq 0) { break }
  }
  return "ok"
}

$result = ""
try { $result = Main } catch { $result = "error: " + $_.Exception.Message }
try {
  Set-Content -Path (Join-Path $DIR "last-run.txt") -Value ((Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ") + " " + $result) -Encoding UTF8
} catch {}
