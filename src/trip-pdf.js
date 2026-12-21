// Draw one A4 page at a time using the device's fonts, including Samoan
// punctuation and non-Latin dates. Encode locally, without a font download.
export async function downloadPlan(days,title) {
  const canvas = document.createElement("canvas");
  canvas.width = 1240;
  canvas.height = 1754;
  const ctx = canvas.getContext("2d");
  const images = [];
  const blue = "#002b7f";
  let y;
  function text(value,x,top,size,weight=500,color="#202226") {
    ctx.fillStyle = color;
    ctx.font = weight + " " + size + "px sans-serif";
    ctx.fillText(value,x,top,1150-x);
  }
  function header() {
    ctx.fillStyle = "white";
    ctx.fillRect(0,0,1240,1754);
    text("Malaga o Samoa",86,105,40,700,blue);
    text(title,84,192,64,700);
    text(String(images.length+1),1110,1668,26);
    y = 218;
  }
  async function finish() {
    const blob = await new Promise(resolve => canvas.toBlob(resolve,"image/jpeg",.93));
    if (!blob || blob.type !== "image/jpeg") throw Error("JPEG unavailable");
    images.push(blob);
  }
  header();
  for (const {day,stops} of days) {
    for (const [i,[name,region]] of stops.entries()) {
      const heading = !i || y+105 > 1600;
      if (y+105+(heading?100:0) > 1600) { await finish(); header(); }
      if (heading) {
        ctx.fillStyle = "#edf3ff";
        ctx.fillRect(84,y+18,1072,76);
        text(day,110,y+70,34,700,blue);
        y += 100;
      }
      text(String(i+1).padStart(2,"0"),110,y+51,30,700,blue);
      text(name,195,y+51,35,700);
      text(region,195,y+90,27,500,"#425366");
      y += 105;
    }
  }
  await finish();
  const url = URL.createObjectURL(pdf(images));
  const link = document.createElement("a");
  link.href = url;
  link.download = "Malaga-o-Samoa.pdf";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url),60000);
}

// PDF 1.4 with three objects per page (page, JPEG, drawing instructions).
// All structural strings are ASCII so offsets are byte-exact.
function pdf(images) {
  const chunks = [], offsets = [];
  let size = 0;
  function append(...parts) {
    for (const part of parts) {
      chunks.push(part);
      size += part.size ?? part.length;
    }
  }
  function object(...body) {
    offsets.push(size);
    append(offsets.length+" 0 obj\n",...body,"\nendobj\n");
  }
  append("%PDF-1.4\n");
  object("<< /Type /Catalog /Pages 2 0 R >>");
  const kids = images.map((_,i) => (3+i*3)+" 0 R").join(" ");
  object(`<< /Type /Pages /Count ${images.length} /Kids [${kids}] >>`);
  const draw = "q 595 0 0 842 0 0 cm /Art Do Q";
  for (const image of images) {
    const id = offsets.length+1;
    object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Art ${id+1} 0 R >> >> /Contents ${id+2} 0 R >>`);
    object(`<< /Type /XObject /Subtype /Image /Width 1240 /Height 1754 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.size} >>\nstream\n`,image,"\nendstream");
    object(`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
  }
  const start = size, count = offsets.length+1;
  append(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (const offset of offsets) append(String(offset).padStart(10,"0")+" 00000 n \n");
  append(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`);
  return new Blob(chunks,{type:"application/pdf"});
}
