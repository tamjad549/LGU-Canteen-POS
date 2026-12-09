# Tablet and LAN setup

## Local Windows host

1. Run MySQL and the application on the Windows computer. Build/start is preferred for daily use.
2. Connect the host and tablets to the same trusted Wi-Fi/LAN. Guest Wi-Fi often isolates clients; ask campus IT to allow tablet-to-host connectivity on the chosen web port.
3. Run `ipconfig` on Windows and find the IPv4 address of the active Wi-Fi/Ethernet adapter. Example: `192.168.1.20`.
4. Set `HOST=0.0.0.0`, `PORT=3000`, and these exact origins in `.env`:

```dotenv
APP_ORIGIN=http://localhost:3000
ALLOWED_ORIGINS=http://192.168.1.20:3000
COOKIE_SECURE=false
```

5. Restart the application. On the tablet open `http://192.168.1.20:3000`. Substitute your actual IP.
6. Sign in with the employee account, select the counter, and open a shift.

**Do not enter `localhost` on the tablet.** That refers to the tablet itself. MySQL port 3306 is not required on the LAN. Only the web port needs to be reachable.

For Windows Firewall, allow the selected application port on the trusted Private profile only. An administrator can create a scoped rule in PowerShell:

```powershell
New-NetFirewallRule -DisplayName 'LGU Canteen POS LAN' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 3000 -Profile Private -RemoteAddress LocalSubnet
```

Use this only on an approved private network. Do not change a university-managed network profile or firewall policy without the responsible IT team's authorization. A DHCP reservation for the host and network printer avoids changing addresses. Prevent the host from sleeping during service hours.

## Installable web app

The manifest, icons, standalone mode, and offline page are included. On a supported Android browser use the browser's Install app/Add to Home screen option. On iPad use Safari's Share → Add to Home Screen when available. Desktop installation depends on browser support.

HTTPS is required for service-worker/PWA capabilities on a remote origin. `http://localhost` can be treated as a secure context only on the same device. A plain `http://192.168...` LAN address does not receive that localhost exception. It can still open as a normal web page; installation behavior differs by browser.

For a reliable installed experience, use the future HTTPS domain or have campus IT provision trusted local HTTPS. Do not disable browser security or ignore certificate errors.

## Connection behavior

- Local deployment: internet may be disconnected while the host, MySQL, LAN, and printer stay available.
- Live deployment: tablets and the local printer agent need access to the live server.
- If the server is unavailable, paid-order finalization is blocked. A previously open cart may be recovered in the same browser session.
- A pending checkout preserves its request key. Use **Check saved order** or **Retry original checkout**, not a new payment, after an ambiguous response.
- Signing out clears that browser's draft. Resolve any pending sale before signing out.
- The PWA does not maintain a second offline database or synchronize competing installations.

The live server's source and database migration are covered in DEPLOYMENT.md.
