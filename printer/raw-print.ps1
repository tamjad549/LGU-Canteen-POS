param([Parameter(Mandatory=$true)][string]$PrinterName,[Parameter(Mandatory=$true)][string]$FilePath)
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public class LguRawPrinter {
 [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)] public class DOCINFO { public string pDocName="LGU Canteen receipt"; public string pOutputFile=null; public string pDataType="RAW"; }
 [DllImport("winspool.drv", EntryPoint="OpenPrinterW", SetLastError=true, CharSet=CharSet.Unicode)] static extern bool OpenPrinter(string name,out IntPtr printer,IntPtr defaults);
 [DllImport("winspool.drv", SetLastError=true)] static extern bool ClosePrinter(IntPtr printer);
 [DllImport("winspool.drv", EntryPoint="StartDocPrinterW", SetLastError=true, CharSet=CharSet.Unicode)] static extern int StartDocPrinter(IntPtr printer,int level,[In] DOCINFO info);
 [DllImport("winspool.drv", SetLastError=true)] static extern bool EndDocPrinter(IntPtr printer);
 [DllImport("winspool.drv", SetLastError=true)] static extern bool StartPagePrinter(IntPtr printer);
 [DllImport("winspool.drv", SetLastError=true)] static extern bool EndPagePrinter(IntPtr printer);
 [DllImport("winspool.drv", SetLastError=true)] static extern bool WritePrinter(IntPtr printer,IntPtr bytes,int count,out int written);
 public static void Send(string name,byte[] bytes) { IntPtr printer; if(!OpenPrinter(name,out printer,IntPtr.Zero)) throw new Exception("Cannot open Windows printer: "+Marshal.GetLastWin32Error()); IntPtr data=IntPtr.Zero; bool document=false,page=false; try { if(StartDocPrinter(printer,1,new DOCINFO())==0)throw new Exception("StartDocPrinter failed");document=true;if(!StartPagePrinter(printer))throw new Exception("StartPagePrinter failed");page=true;data=Marshal.AllocCoTaskMem(bytes.Length);Marshal.Copy(bytes,0,data,bytes.Length);int written;if(!WritePrinter(printer,data,bytes.Length,out written)||written!=bytes.Length)throw new Exception("Incomplete WritePrinter submission"); } finally {if(data!=IntPtr.Zero)Marshal.FreeCoTaskMem(data);if(page)EndPagePrinter(printer);if(document)EndDocPrinter(printer);ClosePrinter(printer);} }
}
'@
[LguRawPrinter]::Send($PrinterName, [System.IO.File]::ReadAllBytes($FilePath))
