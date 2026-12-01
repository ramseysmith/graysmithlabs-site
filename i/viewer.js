/* Tallyhand invoice link viewer, built from ramseysmith/tallyhand src/engine/linkviewer.ts by scripts/build-link-viewer.mjs. Engine d09464c. Do not edit. */
"use strict";var TallyhandLink=(()=>{var T=Object.defineProperty;var tt=Object.getOwnPropertyDescriptor;var et=Object.getOwnPropertyNames;var nt=Object.prototype.hasOwnProperty;var it=(t,e)=>{for(var i in e)T(t,i,{get:e[i],enumerable:!0})},rt=(t,e,i,r)=>{if(e&&typeof e=="object"||typeof e=="function")for(let n of et(e))!nt.call(t,n)&&n!==i&&T(t,n,{get:()=>e[n],enumerable:!(r=tt(e,n))||r.enumerable});return t};var ot=t=>rt(T({},"__esModule",{value:!0}),t);var Lt={};it(Lt,{renderInvoiceLink:()=>Tt});function at(t){let[e,i,r]=t.split("-").map(Number);return new Date(e,(i??1)-1,r??1)}var st=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];function k(t){let e=at(t);return`${st[e.getMonth()]} ${e.getDate()}, ${e.getFullYear()}`}function L(t){return Math.round(Math.round(t.qty*100)*t.rate/100)}function U(t,e,i){let r=t.reduce((f,h)=>f+L(h),0),n=0;i&&(n=i.kind==="amount"?i.value:Math.round(r*i.value/100)),n=Math.max(0,Math.min(n,r));let o=r-n,a=e>0?Math.round(o*e/100):0;return{subtotal:r,discount:n,taxable:o,tax:a,total:o+a}}function W(t,e="USD",i){try{return new Intl.NumberFormat(i??"en-US",{style:"currency",currency:e}).format(t/100)}catch{return`${(t/100).toFixed(2)} ${e}`}}function H(t){return String(Math.round(t*100)/100)}var pt={venmo:"Venmo",cashapp:"Cash App",paypal:"PayPal",zelle:"Zelle"},lt=["venmo","cashapp","zelle"];function dt(t,e){let i=(e??"").trim();return i?t==="zelle"?i:(i=i.replace(/^https?:\/\//i,"").replace(/^www\./i,""),t==="venmo"&&(i=i.replace(/^(account\.)?venmo\.com\/(u\/)?/i,"").replace(/^@/,"")),t==="cashapp"&&(i=i.replace(/^cash\.app\//i,"").replace(/^\$/,"")),t==="paypal"&&(i=i.replace(/^(paypal\.me|paypal\.com\/paypalme)\//i,"")),/\s/.test(i)?"":(i=i.split(/[/?#]/)[0],/^[A-Za-z0-9_.-]{1,40}$/.test(i)?i:"")):""}function ct(t){return(Math.max(0,Math.round(t))/100).toFixed(2)}function K(t,e,i,r){if(!t)return[];let n=[],o=(i||"USD").toUpperCase()==="USD",a=ct(e),f=encodeURIComponent(r),h=["venmo","cashapp","paypal","zelle"];for(let l of h){if(!o&&lt.includes(l))continue;let u=dt(l,t[l]);if(!u)continue;let y=pt[l];l==="venmo"?n.push({app:l,label:y,handle:`@${u}`,url:`https://venmo.com/${u}?txn=pay&amount=${a}&note=${f}`}):l==="cashapp"?n.push({app:l,label:y,handle:`$${u}`,url:`https://cash.app/$${u}/${a}`}):l==="paypal"?n.push({app:l,label:y,handle:`paypal.me/${u}`,url:`https://paypal.me/${u}/${a}${(i||"USD").toUpperCase()}`}):n.push({app:l,label:y,handle:u})}return n}var Y="I authorize the work described above.";var ut={invoice:"Invoice",estimate:"Estimate",receipt:"Receipt",workorder:"Work Order"},mt={invoice:"Amount due",estimate:"Estimate total",receipt:"Amount paid",workorder:"Total"},ft={invoice:"Bill to",estimate:"Prepared for",receipt:"Bill to",workorder:"Customer"},ht={cash:"Cash",check:"Check",card:"Card",transfer:"Bank transfer",app:"Payment app",other:"Other"};function d(t){return(t??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function $(t){return d(t).replace(/\n/g,"<br/>")}function E(t){if(!t)return null;let e=t.trim();return/^https?:\/\//i.test(e)?e:/^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(e)?`https://${e}`:null}var gt="Made with Tallyhand",xt="https://graysmithlabs.com/apps/tallyhand.html?ref=pdf";function yt(t,e=220,i=70){let r=t.paths.filter(n=>/^[MLml0-9.\s-]+$/.test(n));return!r.length||!(t.width>0)||!(t.height>0)?"":`<svg class="sig" xmlns="http://www.w3.org/2000/svg" width="${e}" height="${i}" viewBox="0 0 ${t.width} ${t.height}" preserveAspectRatio="xMidYMid meet">${r.map(n=>`<path d="${n}" fill="none" stroke="#111" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`).join("")}</svg>`}function bt(t){let e=new Date(t);if(Number.isNaN(e.getTime()))return"";let i=e.toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"});return`${k(t.slice(0,10))}, ${i}`}function q(t,e){return e?`<div class="signbox"><h3>${d(t)}</h3>${yt(e)}<div class="sigline"></div><p><strong>${d(e.name)||"&nbsp;"}</strong></p><p class="muted">${d(bt(e.signedAt))}</p></div>`:`<div class="signbox"><h3>${d(t)}</h3><div class="sigline"></div><p class="muted">Signature</p><div class="sigline short"></div><p class="muted">Printed name and date</p></div>`}function kt(t,e){return!!t.signature||!!e.askWorkOrderSignature}var $t="#1F4D3A";function wt(t,e){var r;let i=(r=t.accentColor)==null?void 0:r.trim();return e&&i&&/^#[0-9a-f]{6}$/i.test(i)?i:$t}function J(t,e,i,r){var _,z,j;let n=e.currency||"USD",o=s=>W(s,n),a=U(t.lines,t.taxRate,t.discount),f=ut[r.mode],h=wt(e,r.premium),l=E(e.paymentLink),u=[[`${f} number`,t.number]];u.push(["Date",k(t.issueDate)]),r.mode==="invoice"&&u.push(["Due",!t.dueDate||t.dueDate===t.issueDate?"On receipt":k(t.dueDate)]),r.mode==="workorder"&&t.scheduledDate&&u.push(["Scheduled",k(t.scheduledDate)]),r.mode==="receipt"&&t.paidAt&&(u.push(["Paid",k(t.paidAt.slice(0,10))]),t.paidMethod&&u.push(["Method",ht[t.paidMethod]]));let y=[e.ownerName,e.address,e.phone,e.email,e.website].filter(Boolean).map(s=>$(s)).join("<br/>"),w=i?[`<strong>${d(i.name)}</strong>`,$(i.address),d(i.phone),d(i.email)].filter(Boolean).join("<br/>"):"",D=t.lines.some(s=>!!s.date),p=r.mode!=="workorder"||t.showPrices!==!1,A=t.lines.map(s=>`<tr>
  ${D?`<td class="date">${s.date?d(k(s.date).replace(/, \d{4}$/,"")):""}</td>`:""}
  <td class="desc">${$(s.description)}</td>
  <td class="num">${d(H(s.qty))}</td>
  ${p?`<td class="num">${o(s.rate)}</td>
  <td class="num">${o(L(s))}</td>`:""}
</tr>`).join(""),b=[];if((a.discount>0||a.tax>0)&&b.push(`<tr><td>Subtotal</td><td>${o(a.subtotal)}</td></tr>`),a.discount>0){let s=((_=t.discount)==null?void 0:_.kind)==="percent"?`Discount (${t.discount.value}%)`:"Discount";b.push(`<tr><td>${s}</td><td>&minus;${o(a.discount)}</td></tr>`)}a.tax>0&&b.push(`<tr><td>Tax (${t.taxRate}%)</td><td>${o(a.tax)}</td></tr>`);let C=mt[r.mode];b.push(`<tr class="grand"><td>${C}</td><td>${o(a.total)}</td></tr>`);let v=r.mode==="invoice"?K(e.payApps,a.total,n,`${f} ${t.number}`):[],R=v.map(s=>s.url?`<a class="paylink app" href="${d(s.url)}">Pay with ${d(s.label)}<span>${d(s.handle)}</span></a>`:`<span class="paylink app plain">${d(s.label)}<span>${d(s.handle)}</span></span>`).join(""),m=r.mode==="invoice"&&(e.paymentNote||l||v.length)?`<div class="block"><h3>How to pay</h3>${e.paymentNote?`<p>${$(e.paymentNote)}</p>`:""}${v.length||l?`<div class="paylinks">${R}${l?`<a class="paylink" href="${d(l)}">Pay online</a>`:""}</div>`:""}</div>`:"",g="";if(r.mode==="workorder"){let s=(t.checklist??[]).filter(x=>x.text.trim()),N=s.length?`<div class="block"><h3>Checklist</h3><ul class="checklist">${s.map(x=>`<li><span class="box${x.done?" done":""}">${x.done?"&#10003;":""}</span>${d(x.text)}</li>`).join("")}</ul></div>`:"",F=(r.photos??[]).filter(x=>/^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(x)).slice(0,6),Q=F.length?`<div class="block"><h3>Photos</h3><div class="photos">${F.map(x=>`<img src="${x}"/>`).join("")}</div></div>`:"",X=((z=e.workOrderLine)==null?void 0:z.trim())||Y,G=kt(t,e)?`<div class="block auth"><p>${$(X)}</p><div class="signs">${q("Customer",t.signature)}${t.completionSignature?q("Work completed",t.completionSignature):""}</div></div>`:"";g=N+Q+G}let P=r.premium&&((j=e.logo)!=null&&j.startsWith("data:image/"))?`<img class="logo" src="${e.logo}"/>`:"",S=r.mode==="receipt"?'<div class="stamp">Paid</div>':"",M=r.premium?"":`<p class="credit"><a href="${xt}">${d(gt)}</a></p>`;return`<!doctype html>
<html><head><meta charset="utf-8"/>
<meta name="viewport" content="${r.preview?"width=660":"width=device-width, initial-scale=1"}"/>
<style>
  @page { margin: 36px 40px; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { font-family: -apple-system, 'Helvetica Neue', Helvetica, Arial, sans-serif; color: #1C2321; font-size: 12px; line-height: 1.45; margin: 0; }
  .top { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; }
  .brand { display: flex; gap: 14px; align-items: flex-start; }
  .logo { width: 64px; height: 64px; object-fit: contain; border-radius: 10px; }
  .bizname { font-size: 18px; font-weight: 700; margin: 0 0 4px; }
  .muted { color: #5B6660; }
  .title { text-align: right; }
  .title h1 { font-size: 30px; letter-spacing: 3px; text-transform: uppercase; color: ${h}; margin: 0 0 8px; }
  .meta td { padding: 1px 0 1px 14px; text-align: right; }
  .meta td:first-child { color: #5B6660; }
  .parties { display: flex; gap: 32px; margin: 28px 0 18px; }
  .parties h3, .block h3 { font-size: 10px; letter-spacing: 1.5px; text-transform: uppercase; color: #5B6660; margin: 0 0 4px; }
  table.items { width: 100%; border-collapse: collapse; margin-top: 8px; }
  table.items th { text-align: left; font-size: 10px; letter-spacing: 1.2px; text-transform: uppercase; color: #fff; background: ${h}; padding: 8px 10px; }
  table.items th.num, table.items td.num { text-align: right; white-space: nowrap; }
  table.items .date { white-space: nowrap; width: 64px; color: #5B6660; }
  table.items th.date { color: #fff; }
  table.items td { padding: 9px 10px; border-bottom: 1px solid #E4E0D6; vertical-align: top; }
  table.items tr:nth-child(even) td { background: #FAF8F3; }
  .totals { margin-left: auto; margin-top: 12px; border-collapse: collapse; min-width: 260px; }
  .totals td { padding: 5px 10px; text-align: right; }
  .totals td:first-child { color: #5B6660; }
  .totals tr.grand td { font-size: 16px; font-weight: 700; color: #1C2321; border-top: 2px solid ${h}; padding-top: 9px; }
  .block { margin-top: 22px; }
  .block p { margin: 0 0 4px; }
  .paylinks { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 6px; }
  .paylink { display: inline-block; background: ${h}; color: #fff; text-decoration: none; font-weight: 700; padding: 8px 16px; border-radius: 8px; }
  .paylink.app span { display: block; font-weight: 500; font-size: 10px; opacity: 0.85; }
  .paylink.plain { background: #F1EEE6; color: #1C2321; }
  .stamp { position: absolute; top: 150px; right: 40px; transform: rotate(-12deg); border: 3px solid #2F7D55; color: #2F7D55; font-size: 30px; font-weight: 800; letter-spacing: 4px; text-transform: uppercase; padding: 4px 18px; border-radius: 8px; opacity: 0.85; }
  ul.checklist { list-style: none; padding: 0; margin: 4px 0 0; columns: 2; column-gap: 28px; }
  ul.checklist li { display: flex; gap: 8px; align-items: flex-start; padding: 3px 0; break-inside: avoid; }
  .box { display: inline-block; flex: none; width: 13px; height: 13px; border: 1.5px solid #5B6660; border-radius: 3px; font-size: 10px; line-height: 11px; text-align: center; color: #fff; }
  .box.done { background: ${h}; border-color: ${h}; }
  .photos { display: grid; grid-template-columns: 240px 240px; gap: 10px; margin-top: 6px; }
  .photos img { width: 240px; height: 180px; object-fit: cover; border-radius: 6px; break-inside: avoid; }
  .auth { break-inside: avoid; }
  .scope { margin-top: 0; }
  .signs { display: flex; gap: 36px; margin-top: 10px; }
  .signbox { width: 240px; }
  .signbox .sig { display: block; margin-bottom: -6px; }
  .sigline { border-bottom: 1px solid #1C2321; height: 44px; margin-bottom: 3px; }
  .signbox .sig + .sigline { height: 0; }
  .sigline.short { height: 28px; }
  .footer { margin-top: 36px; color: #5B6660; text-align: center; }
  /* The free tier credit: one tiny line pinned to the bottom of the page, never in the middle of the content. */
  .credit { position: fixed; left: 0; right: 0; bottom: 0; margin: 0; text-align: center; font-size: 6.5px; letter-spacing: 0.2px; line-height: 1; }
  .credit a { color: #A9B0AB; text-decoration: none; }
  .page { position: relative; }
  ${r.preview?`html { background: #E6E2D8; } body { padding: 24px 0 40px; }
  .page { width: 612px; min-height: 792px; margin: 0 auto; background: #fff; padding: 36px 40px 48px; box-shadow: 0 2px 14px rgba(0,0,0,0.12); border-radius: 4px; }
  .credit { position: absolute; bottom: 16px; }
  .stamp { top: 186px; right: 76px; }`:""}
</style></head>
<body>${r.preview?'<script>function fit(){document.body.style.zoom=String(Math.min(1,window.innerWidth/660));}fit();addEventListener("resize",fit);<\/script>':""}<div class="page">
  ${S}
  <div class="top">
    <div class="brand">${P}<div>
      <p class="bizname">${d(e.name||"Your business")}</p>
      <div class="muted">${y}</div>
    </div></div>
    <div class="title"><h1>${f}</h1>
      <table class="meta">${u.map(([s,N])=>`<tr><td>${d(s)}</td><td>${d(N)}</td></tr>`).join("")}</table>
    </div>
  </div>
  ${w?`<div class="parties"><div><h3>${ft[r.mode]}</h3>${w}</div></div>`:'<div class="parties"></div>'}
  ${r.mode==="workorder"?'<div class="block scope"><h3>Scope of work</h3></div>':""}
  <table class="items">
    <thead><tr>${D?'<th class="date">Date</th>':""}<th>Description</th><th class="num">Qty</th>${p?'<th class="num">Rate</th><th class="num">Amount</th>':""}</tr></thead>
    <tbody>${A||`<tr><td colspan="${(D?3:2)+(p?2:0)}" class="muted">No items</td></tr>`}</tbody>
  </table>
  ${p?`<table class="totals">${b.join("")}</table>`:""}
  ${m}
  ${t.notes?`<div class="block"><h3>Notes</h3><p>${$(t.notes)}</p></div>`:""}
  ${g}
  ${e.footer?`<div class="footer">${$(e.footer)}</div>`:'<div class="footer">Thank you for your business.</div>'}
  ${M}
</div></body></html>`}var vt="1",Dt=40;var At="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";function Pt(t){let e="";for(let i=0;i<t.length;){let r=t[i],n,o;if(r<128)[n,o]=[r,1];else if(r>=192&&r<224)[n,o]=[r&31,2];else if(r>=224&&r<240)[n,o]=[r&15,3];else if(r>=240&&r<248)[n,o]=[r&7,4];else return null;if(i+o>t.length)return null;for(let a=1;a<o;a++){let f=t[i+a];if((f&192)!==128)return null;n=n<<6|f&63}i+=o,e+=String.fromCodePoint(n)}return e}function St(t){if(!/^[A-Za-z0-9_-]*$/.test(t)||t.length%4===1)return null;let e=[];for(let i=0;i<t.length;i+=4){let r=t.slice(i,i+4),n=0;for(let o=0;o<4;o++)n=n<<6|(o<r.length?At.indexOf(r[o]):0);e.push(n>>16&255),r.length>2&&e.push(n>>8&255),r.length>3&&e.push(n&255)}return Pt(e)}function Mt(t){for(let e of Object.keys(t))(t[e]===void 0||t[e]==="")&&delete t[e];return t}var Ot=["invoice","estimate","workorder"],Bt=["draft","sent","paid","accepted","declined","signed","done"],Ct=["cash","check","card","transfer","app","other"],V=/^\d{4}-\d{2}-\d{2}$/,c=(t,e=2e3)=>typeof t=="string"&&t.length<=e?t:void 0,O=(t,e,i)=>typeof t=="number"&&Number.isFinite(t)&&t>=e&&t<=i?t:void 0,B=t=>typeof t=="string"&&V.test(t)?t:void 0,I=(t,e)=>e.includes(t)?t:void 0;function Z(t){let e=t.includes("#")?t.slice(t.indexOf("#")+1):t,i=e.indexOf(".");if(i<0||e.slice(0,i)!==vt)return null;let r=St(e.slice(i+1));if(!r)return null;let n;try{n=JSON.parse(r)}catch{return null}if(!n||typeof n!="object"||!n.b||typeof n.b!="object")return null;let o=I(n.k,Ot),a=I(n.s,Bt),f=B(n.i),h=c(n.b.n,200);if(!o||!a||!f||h===void 0||!Array.isArray(n.l)||n.l.length>Dt)return null;let l=[];for(let[m,g]of n.l.entries()){if(!Array.isArray(g))return null;let P=c(g[0]),S=O(g[1],-1e6,1e6),M=O(g[2],-1e10,1e10);if(P===void 0||S===void 0||M===void 0)return null;l.push({id:`l${m}`,description:P,qty:S,rate:Math.round(M),date:B(g[3])})}let u;if(Array.isArray(n.x)){let m=O(n.x[1],0,n.x[0]===1?100:1e10);m!==void 0&&(u=n.x[0]===1?{kind:"percent",value:m}:{kind:"amount",value:Math.round(m)})}let y=typeof n.pa=="string"&&V.test(n.pa.slice(0,10))&&n.pa.length<=40?n.pa:void 0,w=new Date().toISOString(),D={id:"link",kind:o,number:c(n.n,40)??"",issueDate:f,dueDate:B(n.d),scheduledDate:o==="workorder"?B(n.sd):void 0,lines:l,taxRate:O(n.t,0,100)??0,discount:u,notes:c(n.no),status:a,paidAt:y,paidMethod:I(n.pm,Ct),showPrices:o==="workorder"&&n.sp===0?!1:void 0,checklist:o==="workorder"&&Array.isArray(n.ch)?n.ch.filter(m=>Array.isArray(m)&&c(m[0],500)!==void 0).slice(0,60).map((m,g)=>({id:`c${g}`,text:m[0],done:m[1]===1})):void 0,createdAt:w,updatedAt:w},p=n.b,A;p.pay&&typeof p.pay=="object"&&(A=Mt({venmo:c(p.pay.venmo,80),cashapp:c(p.pay.cashapp,80),paypal:c(p.pay.paypal,200),zelle:c(p.pay.zelle,120)}));let b=typeof p.cu=="string"&&/^[A-Z]{3}$/.test(p.cu)?p.cu:"USD",C={name:h,ownerName:c(p.o,200),email:c(p.e,200),phone:c(p.ph,60),address:c(p.a,500),website:c(p.w,300),paymentNote:c(p.pn,1e3),paymentLink:E(c(p.pl,500))??void 0,payApps:A,currency:b,defaultTaxRate:0,defaultTermsDays:0,invoicePrefix:"INV",estimatePrefix:"EST",nextInvoice:1,nextEstimate:1,footer:c(p.f,1e3),accentColor:typeof p.ac=="string"&&/^#[0-9a-f]{6}$/i.test(p.ac)?p.ac:void 0},v;if(n.c&&typeof n.c=="object"){let m=c(n.c.n,200);m!==void 0&&(v={id:"link",name:m,email:c(n.c.e,200),phone:c(n.c.ph,60),address:c(n.c.a,500),createdAt:w})}return{doc:D,business:C,client:v,mode:o==="estimate"?"estimate":o==="workorder"?"workorder":a==="paid"?"receipt":"invoice",premium:n.p===1}}var Nt=`<style>
  .credit { position: static; margin-top: 18px; font-size: 9px; }
  .credit a { color: #8A928D; }
  @media (max-width: 420px) {
    .top { gap: 12px; }
    .title h1 { font-size: 24px; letter-spacing: 2px; }
    table.items th, table.items td { padding: 8px 5px; }
    .totals { min-width: 0; width: 100%; }
    .parties { margin-top: 20px; }
  }
</style>`;function Tt(t){let e=Z(t);if(!e)return null;let{doc:i,business:r,client:n,mode:o,premium:a}=e,f=J(i,r,n,{mode:o,premium:a}).replace("</head>",`${Nt}</head>`),l=[{invoice:"Invoice",estimate:"Estimate",receipt:"Receipt",workorder:"Work order"}[o],i.number,r.name?`from ${r.name}`:""].filter(Boolean).join(" ");return{html:f,title:l,premium:a}}return ot(Lt);})();
