param([switch]$Details,[switch]$Check,[switch]$LoginOnly)
$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$url='http://127.0.0.1:5000/'
function Test-FlowReady {
    try {
        $r = curl.exe --silent --fail --max-time 4 ($url+'health/ready') | ConvertFrom-Json
        return $r.ready
    } catch {return $false}
}
if (!(Test-FlowReady)) {
    docker compose up -d --no-recreate mongodb redis
    if ($LASTEXITCODE -ne 0) {throw 'Start Docker Desktop and try again.'}
    Start-Process node.exe -ArgumentList 'src/server.js' -WorkingDirectory (Join-Path $PSScriptRoot 'backend') -WindowStyle Hidden
    for ($i=0;$i -lt 40;$i++) {
        Start-Sleep -Seconds 1
        if (Test-FlowReady) {break}
    }
    if (!(Test-FlowReady)) {throw 'Flow BotOps is unavailable.'}
}
if (!$Check -and !$LoginOnly) {Start-Process $url}
if (!$Details -and !$Check -and !$LoginOnly) {exit 0}
$file=Join-Path $env:LOCALAPPDATA 'FlowBotOps\presenter.dpapi'
$credential=New-Object System.Management.Automation.PSCredential('presenter@example.test',(ConvertTo-SecureString (Get-Content -Raw -LiteralPath $file)))
if ($Check -or $LoginOnly) {
    Set-Location (Join-Path $PSScriptRoot 'backend')
    if($LoginOnly){$credential.GetNetworkCredential().Password | node.exe checkPresenter.js --login-only}
    else {$credential.GetNetworkCredential().Password | node.exe checkPresenter.js}
    exit $LASTEXITCODE
}
Add-Type -AssemblyName System.Windows.Forms
$form = New-Object Windows.Forms.Form
$form.Text = 'Flow BotOps | Live account login'
$form.StartPosition = 'CenterScreen'
$form.ClientSize = New-Object Drawing.Size(430,164)
$form.Font = New-Object Drawing.Font('Segoe UI',10)
$form.TopMost = $true
$note = New-Object Windows.Forms.Label
$note.SetBounds(16,12,400,26)
$note.Text = 'Paste the password before closing this window.'
$form.Controls.Add($note)
foreach ($item in @('Email','Password')) {
    $field = New-Object Windows.Forms.TextBox
    $field.ReadOnly = $true
    if ($item -eq 'Email') {
        $field.SetBounds(16,44,396,28)
        $field.Text = $credential.UserName
    } else {
        $field.SetBounds(16,80,396,28)
        $field.UseSystemPasswordChar = $true
        $field.Text = $credential.GetNetworkCredential().Password
    }
    $form.Controls.Add($field)
}
$copy = New-Object Windows.Forms.Button
$copy.SetBounds(16,118,190,32)
$copy.Text = 'Copy password'
$copy.Add_Click({[Windows.Forms.Clipboard]::SetText($field.Text); $copy.Text='Copied'})
$form.Controls.Add($copy)
$close = New-Object Windows.Forms.Button
$close.SetBounds(222,118,190,32)
$close.Text = 'Close'
$close.Add_Click({$form.Close()})
$form.Controls.Add($close)
$form.Add_FormClosing({
    if ([Windows.Forms.Clipboard]::GetText() -ceq $field.Text) {[Windows.Forms.Clipboard]::Clear()}
})
[void]$form.ShowDialog()
$form.Dispose()
