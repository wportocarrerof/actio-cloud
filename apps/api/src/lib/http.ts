/**
 * Construye una cabecera `Content-Disposition` segura compatible con RFC 5987,
 * protegiendo contra inyección de cabeceras y caracteres fuera de ASCII imprimible.
 */
export function buildContentDisposition(
  disposition: 'inline' | 'attachment',
  fileName: string,
): string {
  const asciiFallback = fileName
    .replace(/[^\x20-\x7e]/g, '_')
    .replace(/["\\;]/g, '_')
    .slice(0, 180);
  const encoded = encodeURIComponent(fileName);
  return `${disposition}; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
}
