export const CARD_URI = "ui://telya/pay-card-v2.html";
/** Chats drew the first card under this name, so it keeps working. */
export const OLD_CARD_URI = "ui://telya/pay-card-v1.html";
export const CARD_MIME = "text/html;profile=mcp-app";

/** Telya's card inside an AI chat. It shows what was asked and opens Telya. It holds no key and can't pay. */
export const CARD_HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><title>Telya</title><style>:root{color-scheme:light dark}html{background:transparent}
*{box-sizing:border-box}body{margin:0;padding:8px;font:16px/1.4 system-ui,sans-serif;color:#13211b;background:transparent}
.c{max-width:420px;padding:26px;border-radius:30px;background:#0f3d2e;color:#cfe3d7}.t{display:flex;justify-content:space-between;align-items:center;font-weight:700;color:#fff}.t span{padding:4px 12px;border-radius:99px;background:#1d5341;font-size:13px;font-weight:500;color:#cfe3d7}
.a{margin:22px 0 2px;color:#fff;font-size:46px;font-weight:700;letter-spacing:-.04em;line-height:1.05;overflow-wrap:anywhere}.a small{font-size:20px;letter-spacing:0}.w{margin:0 0 18px;font-size:18px;overflow-wrap:anywhere}.w b{color:#fff}
.r{display:flex;gap:18px;align-items:center}.r img{width:116px;height:116px;border-radius:16px;background:#fff;padding:6px}.r p{margin:0;font-size:14px}button{width:100%;min-height:52px;margin-top:18px;border:0;border-radius:99px;background:#ff6a45;color:#2a0d03;font:600 17px system-ui,sans-serif;cursor:pointer}.l{margin:12px 0 0;font-size:13px;overflow-wrap:anywhere}
</style></head><body><div class="c" id="c" hidden><div class="t">Telya<span>Stellar Testnet</span></div><p class="a"><span id="a"></span> <small>USDC</small></p><p class="w"><span id="k"></span> <b id="w"></b><span id="n"></span></p><div class="r"><img id="q" alt="QR code for this payment" hidden><p id="h"></p></div><button id="b" type="button">Review and pay</button><p class="l" id="l" hidden></p></div><script>
(function(){var $=function(i){return document.getElementById(i)},id=0,url="";
function post(m){parent.postMessage(m,"*")}function ask(method,params){id+=1;post({jsonrpc:"2.0",id:id,method:method,params:params});return id}
function size(){post({jsonrpc:"2.0",method:"ui/notifications/size-changed",params:{width:document.documentElement.scrollWidth,height:document.body.scrollHeight+4}})}
function show(r){var d=r&&r.structuredContent;if(!d||typeof d.url!=="string"||d.url.indexOf("https://telya.vercel.app/pay?")!==0)return;url=d.url;
$("a").textContent=String(d.amount||"");$("k").textContent=d.kind==="request"?"to be paid to":"to";$("w").textContent=String(d.to||"");
$("n").textContent=d.from?" from "+(d.from==="base"?"Base":"Stellar"):"";$("h").textContent=d.kind==="request"?"Share the code. Whoever pays approves it themselves.":"Nothing has moved. Scan with your phone, or open it here. You approve with your own fingerprint, face or PIN.";
$("b").textContent=d.kind==="request"?"Open the request":"Review and pay";var q=r._meta&&r._meta["telya/qr"];if(typeof q==="string"&&q.indexOf("data:image/png;base64,")===0){$("q").src=q;$("q").hidden=false}$("c").hidden=false;size()}
$("b").onclick=function(){if(!url)return;if(window.openai&&window.openai.openExternal){window.openai.openExternal({href:url});return}ask("ui/open-link",{url:url});$("l").textContent=url;$("l").hidden=false;size()};
window.addEventListener("message",function(e){if(e.source!==parent)return;var m=e.data;if(!m||m.jsonrpc!=="2.0")return;if(m.id===1&&m.result){post({jsonrpc:"2.0",method:"ui/notifications/initialized"});size()}
else if(m.method==="ui/notifications/tool-result")show(m.params);else if(m.method==="ping"&&m.id!=null)post({jsonrpc:"2.0",id:m.id,result:{}})
else if(m.method==="ui/resource-teardown"&&m.id!=null)post({jsonrpc:"2.0",id:m.id,result:{}})});
ask("ui/initialize",{protocolVersion:"2026-01-26",appInfo:{name:"Telya",version:"1.0.0"},appCapabilities:{}});
if(window.openai&&window.openai.toolOutput)show({structuredContent:window.openai.toolOutput,_meta:window.openai.toolResponseMetadata});window.addEventListener("openai:set_globals",function(){if(window.openai&&window.openai.toolOutput)show({structuredContent:window.openai.toolOutput,_meta:window.openai.toolResponseMetadata})});
})();</script></body></html>`;
