#Requires -RunAsAdministrator
[CmdletBinding(SupportsShouldProcess)]
param(
  # Path to CastFlow.exe (the running app). Required when adding the rule.
  [string]$Exe,
  [switch]$Remove
)
$name = "CastFlow Receiver"
if ($Remove) {
  if ($PSCmdlet.ShouldProcess($name, "Remove firewall rule")) {
    Remove-NetFirewallRule -DisplayName $name -ErrorAction SilentlyContinue
  }
  return
}
if (-not $Exe -or -not (Test-Path $Exe)) { throw "Pass -Exe <path to CastFlow.exe>" }
if (Get-NetFirewallRule -DisplayName $name -ErrorAction SilentlyContinue) {
  Write-Output "CastFlow firewall rule already exists."
  return
}
if ($PSCmdlet.ShouldProcess($name, "Allow CastFlow on private networks, local subnet only")) {
  # Program-scoped so it keeps working when the receiver picks a free port.
  # Private profile + LocalSubnet: never exposed to the public internet.
  New-NetFirewallRule `
    -DisplayName $name `
    -Direction Inbound `
    -Action Allow `
    -Program $Exe `
    -Profile Private `
    -RemoteAddress LocalSubnet | Out-Null
  Write-Output "Added firewall rule '$name' for $Exe (private networks, local subnet)."
}
