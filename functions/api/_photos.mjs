// Photo storage in a Cloudflare R2 bucket bound to this project as PHOTOS.
// Keys are <brand id>/<random id>.<type>. The limits keep the total under R2's 10 GB free allowance:
// 9 JonesyCo brands at 500 MB, plus 50 companies at 100 MB each.
export const PHOTO_MAX=5*1024*1024,BRAND_BYTES=500*1024*1024,BRAND_COUNT=1000,BRANDS_MAX=9,COMPANY_BYTES=100*1024*1024,COMPANY_BRANDS=3;
export const TYPES={jpg:'image/jpeg',png:'image/png',gif:'image/gif'};
export const keyPattern=/^[a-z0-9-]{1,64}\/[0-9a-f-]{36}\.(jpg|png|gif)$/;
// The type comes from the file's own first bytes, never from what the browser says it is.
export function sniff(b){
 if(b[0]===0xff&&b[1]===0xd8&&b[2]===0xff)return 'jpg';
 if([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a].every((x,i)=>b[i]===x))return 'png';
 if(['GIF87a','GIF89a'].includes(String.fromCharCode(...b.slice(0,6))))return 'gif';
 return ''
}
export async function listPhotos(bucket,brand){
 const objects=[];let cursor;
 do{const r=await bucket.list({prefix:brand+'/',limit:1000,include:['customMetadata'],...(cursor?{cursor}:{})});objects.push(...r.objects);cursor=r.truncated?r.cursor:null}while(cursor&&objects.length<3000);
 return objects
}
