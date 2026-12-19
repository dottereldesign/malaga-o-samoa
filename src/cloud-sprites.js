// Classic has eight independently drifting banks but only three source images.
// Bake the soft edge and shadow once per image. Applying two gradient masks
// and a blurred drop-shadow to every scaled bank stalls mobile compositors.
export const cloudArt=["sunlit-cumulus","leeward-cloudbank","distant-cloudlets"]
  .map(name=>import.meta.env.BASE_URL+"assets/atmosphere/"+name+".webp");

async function feathered(url,tint,valid) {
  const image=new Image();
  image.src=url;
  await image.decode();
  if(!valid()) return;
  const w=576,h=Math.round(w*image.height/image.width);
  function surface(width,height) {
    const canvas=document.createElement("canvas");
    canvas.width=width;
    canvas.height=height;
    return canvas.getContext("2d");
  }
  const shape=surface(w,h);
  if(tint) shape.filter=tint;
  shape.drawImage(image,0,0,w,h);
  if(tint) shape.filter="none";
  shape.globalCompositeOperation="destination-in";
  for(const [x,y,from,to] of [[w,0,.14,.86],[0,h,.16,.76]]){
    const mask=shape.createLinearGradient(0,0,x,y);
    mask.addColorStop(0,"transparent");
    mask.addColorStop(from,"black");
    mask.addColorStop(to,"black");
    mask.addColorStop(1,"transparent");
    shape.fillStyle=mask;
    shape.fillRect(0,0,w,h);
  }
  // Reserve an eighth of the source width on every edge for the shadow.
  const pad=w/8,scale=w/200;
  const sprite=surface(w+pad*2,h+pad*2);
  sprite.shadowOffsetX=-6*scale;
  sprite.shadowOffsetY=11*scale;
  sprite.shadowBlur=12*scale;
  sprite.shadowColor="#001e3880";
  sprite.drawImage(shape.canvas,pad,pad);
  return new Promise((resolve,reject)=>sprite.canvas.toBlob(blob=>blob?resolve(blob):reject()));
}

export function cloudSprites(banks) {
  let pending,urls,scene,filter;
  return function update(mood) {
    if (mood===scene) return;
    scene=mood;
    // Read only on scene changes. Keep CSS tinting where Canvas2D filters
    // aren't available, and reuse the same sheets for matching palettes.
    const canTint=globalThis.CanvasRenderingContext2D && "filter" in CanvasRenderingContext2D.prototype;
    const tint=mood && canTint ? getComputedStyle(banks).getPropertyValue("--tint").trim() : "";
    if (mood && tint===filter && (pending || urls)) return;
    filter=tint;
    pending=null;
    if (urls) {
      banks.removeAttribute("data-sprites");
      banks.removeAttribute("data-tinted");
      urls.forEach((url,i)=>{
        banks.style.removeProperty("--sprite-"+i);
        URL.revokeObjectURL(url);
      });
      urls=null;
    }
    if (!mood) return;
    const valid=()=>pending===request;
    const request=pending=Promise.all(cloudArt.map(url=>feathered(url,tint,valid)));
    request.then(blobs=>{
      if (request!==pending) return;
      pending=null;
      urls=blobs.map(blob=>URL.createObjectURL(blob));
      urls.forEach((url,i)=>banks.style.setProperty("--sprite-"+i,"url("+url+")"));
      banks.setAttribute("data-sprites","");
      banks.toggleAttribute("data-tinted",!!tint);
    }).catch(()=>{
      // Retain the independent CSS originals for a partial offline pack,
      // failed decode or devices that cannot allocate a canvas.
      if(valid()) { pending=null; scene=null; }
    });
  };
}
