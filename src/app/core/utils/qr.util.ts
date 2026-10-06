export async function generateQrCodeUrl(payload: string): Promise<string> {
  try {
    const encoded = encodeURIComponent(payload);
    // API de generación QR de alta resolución con paleta Nostromo fosforescente (#00ff66 sobre #080a0c)
    return `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encoded}&color=00ff66&bgcolor=080a0c`;
  } catch (err) {
    console.error('Error al generar QR:', err);
    return '';
  }
}
