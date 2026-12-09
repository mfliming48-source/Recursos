import{initializeApp}from"https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import{getAuth,onAuthStateChanged,signInWithEmailAndPassword,createUserWithEmailAndPassword,GoogleAuthProvider,signInWithPopup,signOut,sendPasswordResetEmail}from"https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import{getFirestore,collection,doc,addDoc,setDoc,deleteDoc,onSnapshot}from"https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import{firebaseConfig}from"./firebase-config.js";
import{slug,hojeISO,calcMes,gastoPorId,folga,dicas,interpretar,serie,saude,metaInfo}from"./mentor.js";

const auth=getAuth(initializeApp(firebaseConfig)),db=getFirestore();
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt=n=>new Intl.NumberFormat("pt-MZ",{style:"currency",currency:"MZN"}).format(n||0);
const sum=a=>a.reduce((s,t)=>s+t.valor,0);
const S={uid:null,tx:[],cats:[],rec:[],metas:[],un:[],mes:hojeISO().slice(0,7)};
const col=n=>collection(db,"users",S.uid,n);
const ref=(n,id)=>doc(db,"users",S.uid,n,id);

/* ---------- Autenticação ---------- */
const erro=e=>{$("auth-err").textContent=["auth/invalid-credential","auth/wrong-password","auth/user-not-found"].includes(e.code)?"Email ou palavra-passe incorrectos.":e.code==="auth/email-already-in-use"?"Este email já tem conta. Use Entrar.":e.message};
const tentar=f=>async()=>{$("auth-err").textContent="";try{await f()}catch(e){erro(e)}};
let modo="entrar";
const setModo=m=>{modo=m;$("m-entrar").setAttribute("aria-selected",m==="entrar");$("m-criar").setAttribute("aria-selected",m==="criar");
  $("auth-t").textContent=m==="entrar"?"Bem-vindo de volta":"Crie a sua conta";
  $("auth-sub").textContent=m==="entrar"?"Entre para ver o seu mês.":"Leva menos de um minuto e é gratuito.";
  $("ok").textContent=m==="entrar"?"Entrar":"Criar conta";$("pass").autocomplete=m==="entrar"?"current-password":"new-password";$("auth-err").textContent=""};
$("m-entrar").onclick=()=>setModo("entrar");$("m-criar").onclick=()=>setModo("criar");
$("f-auth").onsubmit=e=>{e.preventDefault();const em=$("email").value,pw=$("pass").value;tentar(()=>modo==="entrar"?signInWithEmailAndPassword(auth,em,pw):createUserWithEmailAndPassword(auth,em,pw))()};
$("ver").onclick=()=>{const p=$("pass"),v=p.type==="password";p.type=v?"text":"password";$("ver").textContent=v?"Ocultar":"Ver"};
$("esqueci").onclick=tentar(async()=>{const em=$("email").value;if(!em){$("auth-err").textContent="Escreva o seu email primeiro.";return}await sendPasswordResetEmail(auth,em);toast("Enviámos um email para redefinir a palavra-passe.")});
$("google").onclick=tentar(()=>signInWithPopup(auth,new GoogleAuthProvider()));
$("sair").onclick=()=>signOut(auth);

onAuthStateChanged(auth,u=>{
  S.un.forEach(f=>f());S.un=[];
  $("auth").hidden=!!u;$("app").hidden=!u;
  if(!u){S.uid=null;return}
  S.uid=u.uid;iniciarChat();$("ola").textContent="Olá, "+(u.displayName||u.email).split(/[ @]/)[0];
  const sub=(n,k)=>onSnapshot(col(n),s=>{S[k]=s.docs.map(d=>({id:d.id,...d.data()}));render()});
  S.un=[sub("transacoes","tx"),sub("categorias","cats"),sub("recorrentes","rec"),sub("metas","metas")];
});

/* ---------- Separadores e mês ---------- */
const tabs=[...document.querySelectorAll("#tabs button")];
tabs.forEach(b=>b.onclick=()=>{
  document.querySelectorAll(".tab").forEach(s=>s.hidden=s.id!=="t-"+b.dataset.t);
  tabs.forEach(x=>x.setAttribute("aria-selected",x===b));
  const titles={resumo:"Dashboard",mov:"Movimentos",metas:"Metas e poupanças",cat:"Orçamentos",rec:"Recorrentes",proj:"Projectos",rel:"Relatórios",mentor:"Mentor financeiro"};
  $("page-title").textContent=titles[b.dataset.t]||"Meus Recursos";
});
document.addEventListener("click",e=>{
  const go=e.target.closest("[data-go]")?.dataset.go;
  if(go)tabs.find(b=>b.dataset.t===go)?.click();
});
tabs[0].click();
$("mes").value=S.mes;
$("mes").onchange=e=>{S.mes=e.target.value||S.mes;render()};
const hoje=()=>hojeISO();
document.querySelector("#f-mov [name=data]").value=hoje();

/* ---------- Dados ---------- */
const mTx=()=>S.tx.filter(t=>t.data?.startsWith(S.mes)).sort((a,b)=>b.data.localeCompare(a.data));
const despesas=l=>l.filter(t=>t.tipo==="despesa");
const ganhos=l=>l.filter(t=>t.tipo==="ganho");
const porCat=l=>{const m={};l.forEach(t=>m[t.categoria]=(m[t.categoria]||0)+t.valor);return Object.entries(m).sort((a,b)=>b[1]-a[1])};
const limite=c=>(S.cats.find(x=>x.id===slug(c))||{}).limite||0;
const garantirCat=async(nome,tipo)=>{if(!S.cats.some(c=>c.id===slug(nome)))await setDoc(ref("categorias",slug(nome)),{nome,tipo,limite:0})};
const th=(...h)=>`<tr>${h.map(x=>`<th${x.startsWith("#")?' class="n"':""}>${x.replace("#","")}</th>`).join("")}</tr>`;

$("f-mov").onsubmit=async e=>{
  e.preventDefault();const f=new FormData(e.target),cat=f.get("categoria").trim();
  await garantirCat(cat,f.get("tipo"));
  await addDoc(col("transacoes"),{tipo:f.get("tipo"),valor:+f.get("valor"),data:f.get("data"),categoria:cat,descricao:f.get("descricao").trim(),projecto:f.get("projecto").trim()});
  e.target.reset();e.target.data.value=hoje();toast("Movimento guardado.");
};
$("f-rec").onsubmit=async e=>{
  e.preventDefault();const f=new FormData(e.target),cat=f.get("categoria").trim();
  await garantirCat(cat,f.get("tipo"));
  await addDoc(col("recorrentes"),{tipo:f.get("tipo"),descricao:f.get("descricao").trim(),valor:+f.get("valor"),categoria:cat,dia:+f.get("dia")});
  e.target.reset();
};
$("lancar").onclick=async()=>{
  for(const r of S.rec){ // id fixo por recorrente+mês: lançar duas vezes não duplica
    await setDoc(ref("transacoes",`${r.id}_${S.mes}`),{tipo:r.tipo,valor:r.valor,data:`${S.mes}-${String(r.dia).padStart(2,"0")}`,categoria:r.categoria,descricao:r.descricao,projecto:""});
  }
};
document.addEventListener("click",e=>{
  const d=e.target.dataset?.del;if(!d)return;
  const[n,id]=d.split(":");if(confirm("Apagar este registo?"))deleteDoc(ref(n,id));
});
document.addEventListener("change",e=>{
  const id=e.target.dataset?.lim;if(id)setDoc(ref("categorias",id),{limite:+e.target.value||0},{merge:true});
});

/* ---------- Vistas ---------- */
function barras(l){
  const ds=despesas(l),tot=sum(ds);
  return porCat(ds).map(([c,v])=>{
    const lim=limite(c),p=lim?v/lim*100:tot?v/tot*100:0;
    return `<div class="bar ${lim&&p>=100?"over":lim&&p>=80?"warn":""}"><div class="bl"><span>${esc(c)}</span><span>${fmt(v)}${lim?" de "+fmt(lim):""}</span></div><i style="width:${Math.min(p,100)}%"></i></div>`;
  }).join("")||'<p class="empty">Sem despesas neste mês. Registe a primeira em Movimentos.</p>';
}

function render(){
  const l=mTx(),{g,d,p}=calcMes(S.tx,S.mes);
  $("cards").innerHTML=`<div class="c"><span>Ganhos</span><b class="pos">${fmt(g)}</b></div><div class="c"><span>Despesas</span><b class="neg">${fmt(d)}</b></div><div class="c"><span>Poupado</span><b>${fmt(p)}</b></div><div class="c"><span>Sobra</span><b class="${g>=d+p?"pos":"neg"}">${fmt(g-d-p)}</b></div>`;
  $("bars").innerHTML=barras(l);
  const f=folga(S.tx,S.cats,S.mes);
  $("hero").innerHTML=`<div class="hero"><small>${f.dias?"Pode gastar hoje":"Folga variável do mês"}</small><div class="big">${fmt(f.dias?f.dia:f.rest)}</div><p>${f.dias?`Faltam ${f.dias} dias. Renda e poupança ficam de fora.`:"Soma do que sobra nos limites variáveis."}</p></div>`;
  $("dicas").innerHTML=dicas(S.tx,S.cats,S.mes,fmt).map(x=>`<div class="tip"><div class="av">M</div><div>${esc(x)}</div></div>`).join("");
  const sa=saude(S.tx,S.cats,S.mes);
  $("saude").innerHTML=`<div class="ring" style="--p:${sa.pts}"><b>${sa.pts}</b></div><div><h3>Saúde financeira: ${sa.nivel}</h3><ul class="kpi"><li>Poupança <b>${Math.round(sa.taxa*100)}%</b> <small>meta 20%</small></li><li>Limites respeitados <b>${Math.round(sa.disc*100)}%</b></li><li>Reserva <b>${sa.meses.toFixed(1)} meses</b> <small>meta 3</small></li></ul></div>`;
  const sr=serie(S.tx,S.mes),mx=Math.max(1,...sr.flatMap(x=>[x.g,x.d]));
  $("trend").innerHTML=sr.map(x=>`<div class="tc"><div class="tb"><i class="g" style="height:${x.g/mx*100}%" title="Ganhos ${fmt(x.g)}"></i><i class="s" style="height:${x.d/mx*100}%" title="Despesas ${fmt(x.d)}"></i></div><small>${x.mes.slice(5)}/${x.mes.slice(2,4)}</small></div>`).join("");
  $("metas-lista").innerHTML=S.metas.map(m=>{const i=metaInfo(m,S.tx);return `<div class="meta"><div class="bl"><b>${esc(m.nome)}</b><span>${fmt(i.atual)} de ${fmt(m.alvo)}</span></div><div class="bar"><i style="width:${i.pct}%"></i></div><p class="empty">${i.falta?`Faltam ${fmt(i.falta)}. Poupe ${fmt(i.mensal)} por mês até ${esc(m.prazo)}.`:"Meta alcançada! Parabéns."}</p><div class="row"><input type="number" min="1" placeholder="Valor a poupar" data-c="${m.id}" aria-label="Valor a poupar em ${esc(m.nome)}"><button data-poup="${m.id}">Poupar</button><button class="ghost" data-del="metas:${m.id}">Apagar</button></div></div>`}).join("")||'<p class="empty">Crie a primeira meta: fundo de emergência, curso, viagem...</p>';
  $("cats").innerHTML=S.cats.map(c=>`<option value="${esc(c.nome)}">`).join("");

  const recentes=[...S.tx].sort((a,b)=>(b.data||"").localeCompare(a.data||"")).slice(0,6);
  $("recent-list").innerHTML=th("Data","Descrição","Categoria","#Valor")+(recentes.map(t=>`<tr><td>${esc(t.data)}</td><td>${esc(t.descricao||"—")}</td><td>${esc(t.categoria)}</td><td class="n ${t.tipo==="ganho"?"pos":"neg"}">${t.tipo==="ganho"?"+":"−"}${fmt(t.valor)}</td></tr>`).join("")||'<tr><td colspan="4" class="empty">Ainda não existem movimentos registados.</td></tr>');

  $("lista").innerHTML=th("Data","Descrição","Categoria","Projecto","#Valor","")+(l.map(t=>`<tr><td>${esc(t.data)}</td><td>${esc(t.descricao)}</td><td>${esc(t.categoria)}</td><td>${esc(t.projecto)}</td><td class="n ${t.tipo==="ganho"?"pos":"neg"}">${t.tipo==="ganho"?"+":"−"}${fmt(t.valor)}</td><td><button data-del="transacoes:${t.id}">Apagar</button></td></tr>`).join("")||'<tr><td colspan="6" class="empty">Nenhum movimento neste mês.</td></tr>');

  $("cat-lista").innerHTML=th("Categoria","Tipo","#Limite mensal (MZN)")+(S.cats.map(c=>`<tr><td>${esc(c.nome)}</td><td>${c.tipo}</td><td class="n">${c.tipo==="despesa"?`<input type="number" min="0" step="0.01" data-lim="${c.id}" value="${c.limite||0}" aria-label="Limite de ${esc(c.nome)}">`:"—"}</td></tr>`).join("")||'<tr><td colspan="3" class="empty">As categorias aparecem quando registar o primeiro movimento.</td></tr>');

  $("rec-lista").innerHTML=th("Descrição","Tipo","Categoria","Dia","#Valor","")+(S.rec.map(r=>`<tr><td>${esc(r.descricao)}</td><td>${r.tipo}</td><td>${esc(r.categoria)}</td><td>${r.dia}</td><td class="n">${fmt(r.valor)}</td><td><button data-del="recorrentes:${r.id}">Apagar</button></td></tr>`).join("")||'<tr><td colspan="6" class="empty">Sem recorrentes. Adicione o salário e as despesas fixas.</td></tr>');

  const pj={};S.tx.filter(t=>t.projecto).forEach(t=>{const p=pj[t.projecto]??={n:0,g:0,r:0};p.n++;t.tipo==="despesa"?p.g+=t.valor:p.r+=t.valor});
  $("proj-lista").innerHTML=th("Projecto","#Movimentos","#Gasto","#Recebido")+(Object.entries(pj).map(([k,p])=>`<tr><td>${esc(k)}</td><td class="n">${p.n}</td><td class="n neg">${fmt(p.g)}</td><td class="n pos">${fmt(p.r)}</td></tr>`).join("")||'<tr><td colspan="4" class="empty">Preencha o campo Projecto num movimento para o ver aqui.</td></tr>');

  relatorio(l,g,d);
}

function relatorio(l,g,d){
  const[y,m]=S.mes.split("-").map(Number);
  const ant=new Date(Date.UTC(y,m-2,1)).toISOString().slice(0,7);
  const da=sum(despesas(S.tx.filter(t=>t.data?.startsWith(ant))));
  const nome=new Date(Date.UTC(y,m-1,1)).toLocaleDateString("pt-MZ",{month:"long",year:"numeric",timeZone:"UTC"});
  const cats=porCat(despesas(l)),exc=cats.filter(([c,v])=>limite(c)&&v>limite(c));
  const top=despesas(l).sort((a,b)=>b.valor-a.valor).slice(0,5);
  const poup=g?(g-d)/g*100:0,dif=d-da;
  $("relatorio").innerHTML=`<h2>Relatório de ${nome}</h2>
  <p>Ganhos <b class="pos">${fmt(g)}</b> · Despesas <b class="neg">${fmt(d)}</b> · Saldo <b class="${g>=d?"pos":"neg"}">${fmt(g-d)}</b></p>
  <p>${g?`Poupou ${poup.toFixed(1)}% dos ganhos.`:"Sem ganhos registados neste mês."} ${da?`As despesas ${dif>0?"subiram":"desceram"} ${fmt(Math.abs(dif))} face a ${ant}.`:""}</p>
  <h2>Despesas por categoria</h2>${barras(l)}
  <h2>Maiores despesas</h2>${top.length?`<table>${th("Data","Descrição","Categoria","#Valor")}${top.map(t=>`<tr><td>${esc(t.data)}</td><td>${esc(t.descricao)}</td><td>${esc(t.categoria)}</td><td class="n">${fmt(t.valor)}</td></tr>`).join("")}</table>`:'<p class="empty">Sem despesas.</p>'}
  <h2>Limites ultrapassados</h2>${exc.length?`<ul>${exc.map(([c,v])=>`<li>${esc(c)}: ${fmt(v)} para um limite de ${fmt(limite(c))} (+${fmt(v-limite(c))})</li>`).join("")}</ul>`:"<p>Nenhum limite ultrapassado.</p>"}`;
}

$("imprimir").onclick=()=>print();
$("csv").onclick=()=>{
  const q=v=>`"${String(v??"").replace(/"/g,'""')}"`;
  const linhas=[["data","tipo","categoria","descricao","projecto","valor"],...mTx().map(t=>[t.data,t.tipo,t.categoria,t.descricao,t.projecto,t.valor])];
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob(["\ufeff"+linhas.map(r=>r.map(q).join(";")).join("\n")],{type:"text/csv"}));
  a.download=`movimentos-${S.mes}.csv`;a.click();
};

/* ---------- Mentor ---------- */
// Fase 1: interpretar() local. Fase 2: trocar por uma Cloud Function que chama o Claude (tool use)
// e devolve o mesmo formato {acao,...}. A chave da API nunca fica nesta app.
const dizer=(c,h)=>{const m=$("msgs"),e=document.createElement("div");e.className=c;e.innerHTML=h;m.appendChild(e);e.scrollIntoView({block:"end"})};
function iniciarChat(){$("msgs").innerHTML="";dizer("b m","Olá! Sou o seu mentor financeiro. Diga-me o que gastou ou recebeu e eu organizo tudo. Escreva «como estou?» para ver o resumo do mês.")}

async function perguntar(texto){
  dizer("b u",esc(texto));
  const a=interpretar(texto);
  try{
    if(a.acao==="registar"){
      const nova={tipo:a.tipo,valor:a.valor,data:hoje(),categoria:a.categoria,descricao:a.descricao,projecto:""};
      await garantirCat(a.categoria,a.tipo);
      await addDoc(col("transacoes"),nova);
      const lista=[...S.tx,nova],cat=S.cats.find(c=>c.id===slug(a.categoria)),lim=cat?.limite||0,v=gastoPorId(lista,S.mes)[slug(a.categoria)]||0;
      let msg=a.tipo==="ganho"?`Boa! Sugiro guardar 20% (${fmt(a.valor*.2)}) na poupança.`
        :!lim?`${esc(a.categoria)} ainda não tem limite. Diga «limite de ${esc(a.categoria.toLowerCase())} 2000» para definir.`
        :v>lim?`Passou o limite de ${esc(a.categoria)} em ${fmt(v-lim)}.`
        :v/lim>=.8?`Atenção: já usou ${Math.round(v/lim*100)}% do limite de ${esc(a.categoria)}.`
        :`Em ${esc(a.categoria)} ainda tem ${fmt(lim-v)}.`;
      const f=folga(lista,S.cats,S.mes);if(f.dias&&a.tipo==="despesa")msg+=` Hoje pode gastar cerca de <b>${fmt(f.dia)}</b>.`;
      dizer("rec",`<b>${a.tipo==="ganho"?"Ganho":"Despesa"} registado</b><span>Valor</span><span>${fmt(a.valor)}</span><span>Categoria</span><span>${esc(a.categoria)}</span>`);
      dizer("b m",msg);
    }else if(a.acao==="limite"){
      const alvo=S.cats.find(c=>c.tipo==="despesa"&&c.id.startsWith(slug(a.categoria).slice(0,4)));
      const nome=alvo?alvo.nome:a.categoria[0].toUpperCase()+a.categoria.slice(1);
      await setDoc(ref("categorias",slug(nome)),{nome,tipo:"despesa",limite:a.valor},{merge:true});
      dizer("b m",`Feito: limite mensal de <b>${esc(nome)}</b> em <b>${fmt(a.valor)}</b>.`);
    }else if(a.acao==="resumo"){
      const{g,d}=calcMes(S.tx,S.mes),f=folga(S.tx,S.cats,S.mes);
      dizer("b m",`Este mês ganhou <b>${fmt(g)}</b> e gastou <b>${fmt(d)}</b>, saldo de <b>${fmt(g-d)}</b>.${f.dias?` Pode gastar cerca de <b>${fmt(f.dia)}</b> por dia nos próximos ${f.dias} dias.`:""}<br><br>${dicas(S.tx,S.cats,S.mes,fmt).slice(0,2).map(esc).join("<br><br>")}`);
    }else if(a.acao==="hoje"){
      const f=folga(S.tx,S.cats,S.mes);
      dizer("b m",f.dias?`Tem <b>${fmt(f.rest)}</b> livres em gastos variáveis. Para chegar ao fim do mês, gaste até <b>${fmt(f.dia)}</b> hoje.`:"Escolha o mês actual para ver o limite diário.");
    }else dizer("b m","Não percebi. Tente «gastei 350 no almoço», «recebi 3000 de biscate», «como estou?» ou «limite de lazer 3000».");
  }catch(e){dizer("b m","Não consegui guardar agora. Verifique a ligação e tente outra vez.")}
}
$("f-chat").onsubmit=e=>{e.preventDefault();const v=$("inp").value.trim();if(v){$("inp").value="";perguntar(v)}};
document.querySelectorAll(".chip").forEach(b=>b.onclick=()=>perguntar(b.textContent));

/* ---------- Metas e avisos ---------- */
$("f-meta").onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);await addDoc(col("metas"),{nome:f.get("nome").trim(),alvo:+f.get("alvo"),prazo:f.get("prazo")});e.target.reset();toast("Meta criada.")};
document.addEventListener("click",async e=>{
  const id=e.target.dataset?.poup;if(!id)return;
  const v=+document.querySelector(`[data-c="${id}"]`).value,m=S.metas.find(x=>x.id===id);
  if(!(v>0))return toast("Indique o valor a poupar.");
  await garantirCat("Poupança","despesa");
  await addDoc(col("transacoes"),{tipo:"despesa",valor:v,data:hoje(),categoria:"Poupança",descricao:"Meta: "+m.nome,projecto:"",metaId:id});
  toast("Poupança registada na meta.");
});
let tt;function toast(m){const t=$("toast");t.textContent=m;t.classList.add("on");clearTimeout(tt);tt=setTimeout(()=>t.classList.remove("on"),2600)}
