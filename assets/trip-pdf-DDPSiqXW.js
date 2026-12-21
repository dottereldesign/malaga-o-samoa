async function y(f,g){const a=document.createElement("canvas");a.width=1240,a.height=1754;const o=a.getContext("2d"),s=[],c="#002b7f";let t;function i(r,l,h,m,b=500,u="#202226"){o.fillStyle=u,o.font=b+" "+m+"px sans-serif",o.fillText(r,l,h,1150-l)}function p(){o.fillStyle="white",o.fillRect(0,0,1240,1754),i("Malaga o Samoa",86,105,40,700,c),i(g,84,192,64,700),i(String(s.length+1),1110,1668,26),t=218}async function d(){const r=await new Promise(l=>a.toBlob(l,"image/jpeg",.93));if(!r||r.type!=="image/jpeg")throw Error("JPEG unavailable");s.push(r)}p();for(const{day:r,stops:l}of f)for(const[h,[m,b]]of l.entries()){const u=!h||t+105>1600;t+105+(u?100:0)>1600&&(await d(),p()),u&&(o.fillStyle="#edf3ff",o.fillRect(84,t+18,1072,76),i(r,110,t+70,34,700,c),t+=100),i(String(h+1).padStart(2,"0"),110,t+51,30,700,c),i(m,195,t+51,35,700),i(b,195,t+90,27,500,"#425366"),t+=105}await d();const e=URL.createObjectURL(R(s)),n=document.createElement("a");n.href=e,n.download="Malaga-o-Samoa.pdf",n.click(),setTimeout(()=>URL.revokeObjectURL(e),6e4)}function R(f){const g=[],a=[];let o=0;function s(...e){for(const n of e)g.push(n),o+=n.size??n.length}function c(...e){a.push(o),s(a.length+` 0 obj
`,...e,`
endobj
`)}s(`%PDF-1.4
`),c("<< /Type /Catalog /Pages 2 0 R >>");const t=f.map((e,n)=>3+n*3+" 0 R").join(" ");c(`<< /Type /Pages /Count ${f.length} /Kids [${t}] >>`);const i="q 595 0 0 842 0 0 cm /Art Do Q";for(const e of f){const n=a.length+1;c(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Art ${n+1} 0 R >> >> /Contents ${n+2} 0 R >>`),c(`<< /Type /XObject /Subtype /Image /Width 1240 /Height 1754 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${e.size} >>
stream
`,e,`
endstream`),c(`<< /Length ${i.length} >>
stream
${i}
endstream`)}const p=o,d=a.length+1;s(`xref
0 ${d}
0000000000 65535 f 
`);for(const e of a)s(String(e).padStart(10,"0")+` 00000 n 
`);return s(`trailer
<< /Size ${d} /Root 1 0 R >>
startxref
${p}
%%EOF
`),new Blob(g,{type:"application/pdf"})}export{y as downloadPlan};
