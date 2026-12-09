import "./globals.css";
export const metadata = {
  title: "LGU Canteen POS",
  description: "Cafeteria orders, collection slips and daily accounts",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "LGU Canteen",
    statusBarStyle: "default",
  },
};
export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#166534",
};
export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
