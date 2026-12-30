async function buildSummaryPdf({title, request, logo, photo, reference, sentAt, english}) {
  const width = 612;
  const height = 792;
  const margin = 44;
  const right = width - margin;
  const ink = '#231d2c';
  const muted = '#595163';
  const accent = '#653bab';
  const labels = (es, en) => english ? en : es;
  const currency = cents => new Intl.NumberFormat('en-US', {
    style: 'currency', currency: 'USD'
  }).format(cents / 100) + ' USD';
  const images = [];
  const canvas = document.createElement('canvas');
  canvas.width = width * 2;
  canvas.height = height * 2;
  const context = canvas.getContext('2d');
  context.scale(2, 2);
  await Promise.all([logo, photo].map(image => image?.getAttribute('src') && image.decode().catch(() => {})));

  function text(value, x, y, {size = 13, color = ink, bold = false, align = 'left', maxWidth = right - margin} = {}) {
    context.fillStyle = color;
    context.font = (bold ? 'bold ' : '') + size + 'px system-ui';
    context.textAlign = align;
    context.fillText(value, x, y, maxWidth);
  }

  function box(x, y, w, h, color) {
    context.fillStyle = color;
    context.fillRect(x, y, w, h);
  }

  function drawImage(image, x, y, size) {
    if (!image?.naturalWidth || !image.naturalHeight) return false;
    const scale = size / Math.max(image.naturalWidth, image.naturalHeight);
    const w = image.naturalWidth * scale;
    const h = image.naturalHeight * scale;
    context.drawImage(image, x + (size - w) / 2, y + (size - h) / 2, w, h);
    return true;
  }

  function startPage() {
    box(0, 0, width, height, '#ffffff');
    box(0, 0, width, 5, accent);
    const hasLogo = drawImage(logo, margin, 30, 43);
    text('Dreams 3D Makers', margin + (hasLogo ? 55 : 0), 51, {size: 19, bold: true});
    text('dreams3dmakers.com', margin + (hasLogo ? 55 : 0), 70, {size: 11, color: muted});
    if (reference && sentAt) {
      const date = new Intl.DateTimeFormat(english ? 'en-US' : 'es-US', {dateStyle: 'medium'}).format(new Date(sentAt));
      text(date, right, 44, {size: 11, color: muted, align: 'right'});
      text(labels('Referencia', 'Reference'), right, 59, {size: 10, color: muted, align: 'right'});
      text(reference, right, 73, {size: 10, bold: true, align: 'right'});
    }
    box(margin, 91, right - margin, 1, '#dfd7e8');
    text(title, margin, 137, {size: 26, bold: true});
    return 169;
  }

  function finishPage() {
    box(margin, 724, right - margin, 1, '#dfd7e8');
    text('Dreams 3D Makers', margin, 748, {size: 11, color: muted});
    text(String(images.length + 1), right, 748, {size: 11, color: muted, align: 'right'});
    const jpeg = atob(canvas.toDataURL('image/jpeg', 0.94).split(',')[1]);
    images.push(Uint8Array.from(jpeg, character => character.charCodeAt(0)));
  }

  let y = startPage();
  function reserve(height) {
    if (y + height > 699) {
      finishPage();
      y = startPage();
    }
  }

  function paragraph(value, x = margin, lineWidth = right - margin, size = 13, bold = false) {
    const lineHeight = size + 6;
    for (const part of value.split(/\r?\n/)) {
      let line = '';
      for (const word of part.split(/\s+/)) {
        context.font = (bold ? 'bold ' : '') + size + 'px system-ui';
        const candidate = line ? line + ' ' + word : word;
        if (context.measureText(candidate).width <= lineWidth) {
          line = candidate;
          continue;
        }
        if (line) {
          reserve(lineHeight);
          text(line, x, y, {size, bold});
          y += lineHeight;
        }
        line = '';
        for (const character of word) {
          if (context.measureText(line + character).width > lineWidth) {
            reserve(lineHeight);
            text(line, x, y, {size, bold});
            y += lineHeight;
            line = '';
          }
          line += character;
        }
      }
      reserve(lineHeight);
      text(line, x, y, {size, bold});
      y += lineHeight;
    }
  }

  function section(label) {
    reserve(42);
    text(label, margin, y, {size: 12, bold: true, color: accent});
    y += 23;
  }

  const count = request.count;
  if (request.kind === 'catalog') {
    box(margin, y - 13, right - margin, 31, '#f1eaf8');
    text(labels('Producto', 'Product'), margin + 12, y + 7, {bold: true, size: 12});
    text(labels('Cantidad', 'Qty'), 341, y + 7, {align: 'right', bold: true, size: 12});
    text(labels('Precio unitario', 'Unit price'), 447, y + 7, {align: 'right', bold: true, size: 12});
    text('Subtotal', right - 12, y + 7, {align: 'right', bold: true, size: 12});
    y += 46;
    const photoVisible = drawImage(photo, margin + 12, y - 15, 55);
    text(String(count), 341, y, {align: 'right'});
    text(currency(request.total / count), 447, y, {align: 'right'});
    text(currency(request.total), right - 12, y, {align: 'right', bold: true});
    const x = margin + (photoVisible ? 77 : 12);
    const firstRow = y;
    paragraph(request.product, x, 292 - x, 14, true);
    y = Math.max(y, firstRow + (photoVisible ? 50 : 26));
    box(margin, y - 5, right - margin, 1, '#dfd7e8');
    y += 23;

    if (request.description) {
      section(labels('Personalización', 'Customization'));
      paragraph(request.description);
      if (request.reference) paragraph(labels('Archivo de referencia', 'Reference file') + ': ' + request.reference);
      y += 12;
    } else if (request.design) {
      section(labels('Personalización', 'Customization'));
      paragraph(labels('Texto', 'Text') + ': ' + request.design);
      paragraph(labels('Base', 'Base') + ': ' + request.base + '   ·   ' + labels('Color del texto', 'Text color') + ': ' + request.letters);
      y += 12;
    }
    reserve(99);
    box(margin, y - 10, right - margin, 49, '#f1eaf8');
    text(labels('Subtotal estimado', 'Estimated subtotal'), margin + 14, y + 20, {bold: true, color: accent});
    text(currency(request.total), right - 14, y + 21, {size: 18, bold: true, align: 'right'});
    y += 64;
    paragraph(labels('El envío y los descuentos se confirmarán en la cotización.', 'Shipping and discounts will be confirmed in the quote.'));
  } else {
    section(labels('Descripción del proyecto', 'Project description'));
    paragraph(request.description);
    y += 10;
    paragraph(labels('Cantidad', 'Quantity') + ': ' + count);
    if (request.reference) paragraph(labels('Archivo de referencia', 'Reference file') + ': ' + request.reference);
  }

  if (request.notes?.trim()) {
    y += 14;
    section(labels('Notas del cliente', 'Customer notes'));
    paragraph(request.notes.trim());
  }
  y += 15;
  section(labels('Próximo paso', 'Next step'));
  paragraph(reference
    ? labels('Revisaremos tu solicitud y te contactaremos con la cotización final.', 'We will review your request and contact you with the final quote.')
    : labels('Envía tu solicitud desde la página para que podamos revisarla y preparar tu cotización.', 'Submit your request on the website so we can review it and prepare your quote.'));
  finishPage();

  // PDF offsets count bytes. Keep the ASCII syntax and JPEG streams separate.
  const encoder = new TextEncoder();
  const parts = [];
  const offsets = [0];
  let length = 0;
  function append(value) {
    const bytes = typeof value === 'string' ? encoder.encode(value) : value;
    parts.push(bytes);
    length += bytes.length;
  }
  function object(id, ...contents) {
    offsets[id] = length;
    append(id + ' 0 obj\n');
    contents.forEach(append);
    append('\nendobj\n');
  }
  append('%PDF-1.4\n');
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  const pages = images.map((_, index) => 3 + 3 * index);
  object(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map(id => id + ' 0 R').join(' ')}] >>`);
  images.forEach((jpeg, index) => {
    const id = pages[index];
    const stream = `q ${width} 0 0 ${height} 0 0 cm /Photo Do Q\n`;
    object(id, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /XObject << /Photo ${id + 1} 0 R >> >> /Contents ${id + 2} 0 R >>`);
    object(id + 1, `<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`, jpeg, '\nendstream');
    object(id + 2, `<< /Length ${stream.length} >>\nstream\n`, stream, 'endstream');
  });
  const xref = length;
  append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  offsets.slice(1).forEach(offset => append(String(offset).padStart(10, '0') + ' 00000 n \n'));
  append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, {type: 'application/pdf'});
}
