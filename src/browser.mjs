import {chromium} from 'playwright';
import {existsSync} from 'node:fs';
export async function executable(){
 if(process.env.CHROME_PATH)return process.env.CHROME_PATH;
 if(existsSync(chromium.executablePath()))return chromium.executablePath();
 if(process.platform!=='linux')return chromium.executablePath();
 try {const {default:packaged}=await import('@sparticuz/chromium'); return await packaged.executablePath();} catch {return chromium.executablePath();}
}
export function flags(proxy){
 return ['--proxy-server='+proxy,'--proxy-bypass-list=<-loopback>','--disable-quic','--disable-background-networking','--disable-extensions','--disable-features=WebRtcHideLocalIpsWithMdns','--force-webrtc-ip-handling-policy=disable_non_proxied_udp','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',...(process.env.NO_CHROME_SANDBOX==='1'?['--no-sandbox']:[])];
}
