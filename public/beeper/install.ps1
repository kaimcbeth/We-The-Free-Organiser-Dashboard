# We The Free Labs <-> Beeper helper installer (Chats), for Windows.
# In PowerShell (Start menu, type PowerShell):
#   Install: $env:WTF_LINK='<link code>'; irm https://we-the-free-labs.vercel.app/beeper/install.ps1 | iex
#   Remove:  $env:WTF_LINK='uninstall'; irm https://we-the-free-labs.vercel.app/beeper/install.ps1 | iex
#   Restart: $env:WTF_LINK='again'; irm https://we-the-free-labs.vercel.app/beeper/install.ps1 | iex
# The link code comes from the Hub (Chats -> Set up).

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

function Install-WtfHubHelper {
  $ErrorActionPreference = "Stop"
  try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
  } catch {}

  $HUB = "https://we-the-free-labs.vercel.app"
  $SUPABASE_URL = "https://jmslxbygvmjtwwxuzkrt.supabase.co"
  $SUPABASE_KEY = "sb_publishable_YJ9cKsYHmEsisU0Grzxmkg_o-ESwfVS" # public key, safe to share
  $DIR = Join-Path $env:LOCALAPPDATA "WTF Hub"
  $TASK = "WTF Hub Beeper"
  $LINK = [string]$env:WTF_LINK
  Remove-Item Env:\WTF_LINK -ErrorAction SilentlyContinue

  if ($env:OS -ne "Windows_NT") { Write-Host "This helper is for Windows. On a Mac, use the Terminal line instead."; return }


  if ($LINK -eq "uninstall") {
    try { Unregister-ScheduledTask -TaskName $TASK -Confirm:$false -ErrorAction SilentlyContinue } catch {}
    Remove-Item -Recurse -Force $DIR -ErrorAction SilentlyContinue
    [void][WtfCred]::Delete("WTF Hub Beeper")
    Write-Host "Removed. To forget your chats in the Hub too, press Disconnect on the Chats page."
    return
  }

  # "again" (or nothing): reuse the link code saved by the last install.
  if ($LINK -eq "again" -or -not $LINK) {
    $LINK = ""
    try { $LINK = [string](Get-Content -Raw (Join-Path $DIR "config.json") | ConvertFrom-Json).link } catch {}
    if (-not $LINK) { Write-Host "This computer hasn't been linked yet. Use the line from the Hub (Chats -> Set up)." -ForegroundColor Yellow; return }
  }

  if ($LINK -notmatch '^[0-9a-f]{48}$') {
    Write-Host "Copy the whole line from the Hub (it has your link code in it)." -ForegroundColor Yellow
    return
  }

  New-Item -ItemType Directory -Force -Path $DIR | Out-Null
  Invoke-WebRequest -UseBasicParsing -Uri "$HUB/beeper/relay.ps1" -OutFile (Join-Path $DIR "relay.ps1")
  $config = @{ supabaseUrl = $SUPABASE_URL; key = $SUPABASE_KEY; link = $LINK } | ConvertTo-Json -Compress
  [IO.File]::WriteAllText((Join-Path $DIR "config.json"), $config)

  # Runs PowerShell with no window flashing up every minute.
  $relay = Join-Path $DIR "relay.ps1"
  $vbs = 'CreateObject("WScript.Shell").Run "powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File ""' + $relay + '""", 0, False'
  [IO.File]::WriteAllText((Join-Path $DIR "run.vbs"), $vbs)

  # The Beeper token, kept in Windows Credential Manager.
  if (-not [WtfCred]::Read("WTF Hub Beeper")) {
    Write-Host ""
    Write-Host "Paste your Beeper token and press Enter (it won't show as you paste)."
    Write-Host "In Beeper: Settings -> Integrations -> Approved connections -> + (turn on 'Allow sensitive actions' so replies can be sent)."
    $secure = Read-Host "Beeper token" -AsSecureString
    $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try { $token = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
    $token = $token.Trim()
    if (-not $token) { Write-Host "No Beeper token entered. Run the same line again when you have it." -ForegroundColor Yellow; return }
    if (-not [WtfCred]::Write("WTF Hub Beeper", "beeper", $token)) { Write-Host "Couldn't save the token in Credential Manager." -ForegroundColor Yellow; return }
  }

  # Every minute, from now and after each sign-in.
  $action = New-ScheduledTaskAction -Execute "wscript.exe" -Argument ('"' + (Join-Path $DIR "run.vbs") + '"')
  $every = New-ScheduledTaskTrigger -Once -At (Get-Date).AddSeconds(5) -RepetitionInterval (New-TimeSpan -Minutes 1)
  $triggers = @($every)
  try {
    $logon = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
    $logon.Repetition = $every.Repetition
    $triggers += $logon
  } catch {}
  $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 5)
  try { Unregister-ScheduledTask -TaskName $TASK -Confirm:$false -ErrorAction SilentlyContinue } catch {}
  try {
    Register-ScheduledTask -TaskName $TASK -Action $action -Trigger $triggers -Settings $settings -Description "Passes your Beeper chats to We The Free Labs." | Out-Null
  } catch {
    # Some computers only let you add a sign-in trigger as an administrator.
    Register-ScheduledTask -TaskName $TASK -Action $action -Trigger $every -Settings $settings -Description "Passes your Beeper chats to We The Free Labs." | Out-Null
  }
  $last = Join-Path $DIR "last-run.txt"
  Remove-Item $last -ErrorAction SilentlyContinue
  Start-ScheduledTask -TaskName $TASK

  Write-Host ""
  Write-Host "Installed. Checking it works..."
  for ($i = 0; $i -lt 20 -and -not (Test-Path $last); $i++) { Start-Sleep -Seconds 1 }
  if (Test-Path $last) { Write-Host ("First run: " + (Get-Content $last -Raw).Trim()) } else { Write-Host "First run: still starting..." }
  Write-Host "Go back to the Hub: your chats appear within a minute." -ForegroundColor Green
}

Install-WtfHubHelper
