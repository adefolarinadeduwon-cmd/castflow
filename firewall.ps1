#Requires -RunAsAdministrator
[CmdletBinding(SupportsShouldProcess)]
param([ValidateRange(1,65535)][int]$Port=4173,[switch]$Remove)
$name="CastFlow HTTPS $Port"
if ($Remove) {
 if ($PSCmdlet.ShouldProcess($name,'Remove firewall rule')) { Remove-NetFirewallRule -DisplayName $name }
} elseif (!(Get-NetFirewallRule -DisplayName $name -ErrorAction SilentlyContinue)) {
 if ($PSCmdlet.ShouldProcess($name,'Allow local subnet on private networks')) {
 New-NetFirewallRule -DisplayName $name -Direction Inbound -Action Allow -Protocol TCP -LocalPort $Port -Profile Private -RemoteAddress LocalSubnet -Program (Get-Command node.exe).Source
 }
}
