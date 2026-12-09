# Receipt printing

## Supported paths

| Mode | Requirements | Result |
| --- | --- | --- |
| Browser | Browser/OS can access a printer | Print dialog; manual confirmation |
| ESC/POS TCP agent | ESC/POS-compatible LAN printer, usually port 9100 | Automatic receipt-byte submission |
| Windows RAW agent | Windows-installed ESC/POS printer and permitted PowerShell/C# compilation | Automatic submission to Windows spooler |
| Simulation | Printer agent with `simulate` destination | Files only; no physical output |

The Windows host is suitable for USB printers supported by their manufacturer's Windows driver and RAW ESC/POS protocol. Universal Bluetooth printing, every USB printer model, vendor SDKs, and direct tablet-to-USB printing are not claimed. The RAW formatter outputs English/ASCII; use browser printing for Unicode text or a printer-specific encoding adaptation.

## Browser printing

Select **Browser / print dialog** in Order puncher. After **Pay & Print**, the saved receipt opens in a separate tab when the browser allows it. Otherwise use **Print receipt & slips** in the saved-order dialog.

Select the printer, 58mm/80mm paper, minimal/zero margins, no browser headers/footers, and appropriate scaling. Each stall slip starts on a separate page/receipt segment. Check the actual printer's continuous-roll settings. Customer receipt and stall slips can be independently disabled in Settings.

Browser mode does not also queue automatic copies. Closing a print dialog does not prove printing completed. Reprints from Orders require a reason and display REPRINT with the original identifiers.

## Automatic printing on the Windows counter PC

1. Install the source/dependencies on the computer connected to the printer. The printer agent uses the same Node installation and root `package.json`.
2. Sign in as owner → **Printing** → create an agent named, for example, “Counter PC”. Copy its one-time token; it is not shown again.
3. On that PC, open PowerShell in the project directory and run:

```powershell
npm.cmd run printer:setup
```

4. Enter the application URL. For local use: `http://localhost:3000` if the app is on this PC, otherwise the host's LAN URL. For live use: `https://YOUR-DOMAIN`.
5. Paste the pairing token. Choose `tcp`, `windows`, or `simulate`. Use a destination key such as `main`.
6. For TCP enter the thermal printer's LAN IP and port. For Windows enter its exact installed printer name. The printer must understand RAW ESC/POS commands.
7. In owner → Printing → **Add printer**, choose the agent, counter, receipt types, and the same destination key. Select 58mm or 80mm.
8. Run:

```powershell
npm.cmd run printer:start
```

9. Use **Test** in the printer mapping. Check the paper, wrapping, feed/cutter behavior, and QR code.
10. On the cashier tablet select **Automatic printer agent**, then place a low-value test order. Verify the customer receipt and all appropriate stall slips.

`printer/.env` holds the local pairing credential. `printer/config.json` holds destinations. Both are excluded from packaged deliverables. An example with multiple destination keys is provided; add local keys there as needed. The server sends only a destination key, not an arbitrary host or shell command.

The Windows helper is `printer/raw-print.ps1`. It uses Windows spooler APIs and does not change machine execution policy. If organizational policy blocks it, obtain an approved/signed script through IT or use the TCP/browser transport.

## Failure and duplicate handling

Print jobs are created inside the sale transaction but sent only after commit. Print failure cannot undo a paid sale. The agent authenticates through an outbound connection, so no printer port or agent listener must be exposed publicly.

Statuses:

- **queued**: waiting for the configured agent.
- **processing**: claimed by one agent.
- **submitted**: transport/spooler accepted the submission; paper output is not guaranteed.
- **failed**: an error prevented submission or the destination is unavailable.
- **uncertain**: submission may have occurred; check paper before reprinting.

The agent keeps a persistent job ledger in `printer/state`. Keep this directory when restarting/updating the agent. Do not run multiple instances against the same local state directory. An interrupted print is not blindly retried; use an audited reprint after checking the printer. Reprinted collection codes never create new digital collection rights.

Revoking an agent blocks further API access; a print already handed to a device cannot be recalled. To pair again, create a new token and rerun printer setup. Connection retries use backoff; failed/uncertain print jobs require operator review.

Simulation files end in `.escpos`; job details explicitly say no physical print was attempted. Physical Windows/printer commissioning remains required for the selected hardware.
