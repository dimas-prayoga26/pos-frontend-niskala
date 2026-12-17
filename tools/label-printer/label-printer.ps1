# Label printer bridge for the POS cup stickers (Windows).
#
# Chrome's print dialog cannot print a label wider than it is long through a
# label driver: it hands the driver its paper short side across, so a 40 x 30
# label prints as 30 x 40 (narrow, a blank label after each). The POS instead
# renders each sticker itself and sends the printer's own commands (TSPL) here,
# and this passes them untouched (RAW) to the Windows printer queue.
#
# Listens on 127.0.0.1 only, and takes jobs only from the POS pages below.
#   GET  /status                -> { ok, printers: [...] }
#   POST /print?printer=<name>  -> body: raw printer bytes -> { ok, bytes }
#
# Start: powershell -WindowStyle Hidden -ExecutionPolicy Bypass -File label-printer.ps1
# (install-startup.ps1 starts it with Windows).
param([int]$Port = 9180)

$AllowedOrigins = @(
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "https://pos.coffeeniskala.com",
  "https://demo.kopiniskala.com"
)

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class LabelRawPrinter {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public class DOCINFO { public string pDocName; public string pOutputFile; public string pDataType; }
  [DllImport("winspool.drv", CharSet = CharSet.Unicode, SetLastError = true)] public static extern bool OpenPrinter(string name, out IntPtr h, IntPtr d);
  [DllImport("winspool.drv", SetLastError = true)] public static extern bool ClosePrinter(IntPtr h);
  [DllImport("winspool.drv", CharSet = CharSet.Unicode, SetLastError = true)] public static extern int StartDocPrinter(IntPtr h, int level, DOCINFO di);
  [DllImport("winspool.drv", SetLastError = true)] public static extern bool EndDocPrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)] public static extern bool StartPagePrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)] public static extern bool EndPagePrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)] public static extern bool WritePrinter(IntPtr h, byte[] b, int n, out int w);
  public static int Send(string printer, byte[] data, string doc) {
    IntPtr h;
    if (!OpenPrinter(printer, out h, IntPtr.Zero)) return -Marshal.GetLastWin32Error();
    try {
      var di = new DOCINFO { pDocName = doc, pDataType = "RAW" };
      if (StartDocPrinter(h, 1, di) == 0) return -Marshal.GetLastWin32Error();
      StartPagePrinter(h);
      int written; WritePrinter(h, data, data.Length, out written);
      EndPagePrinter(h); EndDocPrinter(h);
      return written;
    } finally { ClosePrinter(h); }
  }
}
"@
Add-Type -AssemblyName System.Drawing

function Send-Json($response, [int]$status, $body) {
  $bytes = [Text.Encoding]::UTF8.GetBytes(($body | ConvertTo-Json -Compress -Depth 4))
  $response.StatusCode = $status
  $response.ContentType = "application/json; charset=utf-8"
  $response.OutputStream.Write($bytes, 0, $bytes.Length)
}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://127.0.0.1:$Port/")
$listener.Prefixes.Add("http://localhost:$Port/")
$listener.Start()

while ($listener.IsListening) {
  $context = $listener.GetContext()
  $request = $context.Request
  $response = $context.Response
  try {
    $origin = $request.Headers["Origin"]
    $allowed = $origin -and ($AllowedOrigins -contains $origin)
    if ($allowed) {
      $response.Headers["Access-Control-Allow-Origin"] = $origin
      $response.Headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
      $response.Headers["Access-Control-Allow-Headers"] = "Content-Type"
      # Chrome asks before a public page reaches a local address.
      $response.Headers["Access-Control-Allow-Private-Network"] = "true"
      $response.Headers["Vary"] = "Origin"
    }
    $path = $request.Url.AbsolutePath.TrimEnd("/")
    if (-not $allowed) {
      Send-Json $response 403 @{ ok = $false; message = "origin not allowed" }
    } elseif ($request.HttpMethod -eq "OPTIONS") {
      $response.StatusCode = 204
    } elseif ($request.HttpMethod -eq "GET" -and $path -eq "/status") {
      $printers = @([System.Drawing.Printing.PrinterSettings]::InstalledPrinters)
      Send-Json $response 200 @{ ok = $true; printers = $printers }
    } elseif ($request.HttpMethod -eq "POST" -and $path -eq "/print") {
      $printer = $request.QueryString["printer"]
      $buffer = New-Object System.IO.MemoryStream
      $request.InputStream.CopyTo($buffer)
      $data = $buffer.ToArray()
      if (-not $printer -or -not $data.Length) {
        Send-Json $response 400 @{ ok = $false; message = "printer and data are required" }
      } else {
        $written = [LabelRawPrinter]::Send($printer, $data, "Stiker POS")
        if ($written -lt 0) {
          Send-Json $response 502 @{ ok = $false; message = "printer '$printer' refused the job (error $(-$written))" }
        } else {
          Send-Json $response 200 @{ ok = $true; bytes = $written }
        }
      }
    } else {
      Send-Json $response 404 @{ ok = $false; message = "not found" }
    }
  } catch {
    try { Send-Json $response 500 @{ ok = $false; message = $_.Exception.Message } } catch {}
  } finally {
    $response.Close()
  }
}
