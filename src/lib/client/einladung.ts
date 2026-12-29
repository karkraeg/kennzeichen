// Der QR-Code enthält eine Adresse, damit auch die normale Kamera-App damit etwas anfangen kann.
// Das Token steht hinter #, so landet es in keinem Protokoll des Servers.
export const einladungsAdresse = (herkunft: string, token: string) => `${herkunft}/einladung#${token}`;

/** Das Token, wenn der Text eine Einladung dieser App ist, sonst null. */
export function einladungsToken(text: string, herkunft: string): string | null {
  const anfang = einladungsAdresse(herkunft, '');
  const token = text.startsWith(anfang) ? text.slice(anfang.length) : '';
  return /^[\w-]{20,100}$/.test(token) ? token : null;
}
