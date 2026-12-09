$ErrorActionPreference = "Stop"

Add-Type -AssemblyName System.Management

$query = New-Object System.Management.WqlEventQuery(
    "SELECT * FROM Win32_PowerManagementEvent"
)
$watcher = New-Object System.Management.ManagementEventWatcher($query)
$watcher.Start()

try {
    while ($true) {
        $event = $watcher.WaitForNextEvent()
        if ([int]$event.EventType -eq 4) {
            [Console]::Out.WriteLine('{"state":"sleeping"}')
            [Console]::Out.Flush()
        }
    }
}
finally {
    $watcher.Stop()
    $watcher.Dispose()
}
