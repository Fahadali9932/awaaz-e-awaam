// Cloudflare tokens are single-use. Never forward the edge-verified token to Auth.
export function readProviderCaptcha(request:Request,required:boolean):string|undefined{
 if(!required)return undefined;
 const token=request.headers.get('X-Awaaz-Provider-Bot-Token')??'';
 if(!token||token.length>2048||token===request.headers.get('X-Awaaz-Bot-Token'))throw new Error('Independent provider security verification required');
 return token;
}
export function captchaPayload(token?:string){
 return token?{gotrue_meta_security:{captcha_token:token}}:{};
}
