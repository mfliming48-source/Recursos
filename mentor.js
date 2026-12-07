// Motor do mentor: funções puras, sem Firebase nem DOM.
// A IA só interpreta e explica; todos os números vêm daqui.
// Estas funções e o formato de interpretar() são o contrato a replicar em Kotlin / Cloud Functions.

export const slug=s=>s.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"outros";
const FIXAS=["renda","poupanca"]; // não entram no limite diário
const p2=n=>String(n).padStart(2,"0");
// Data local (evita o erro de fuso horário do toISOString, que em Maputo dá o dia anterior após a meia-noite)
export const hojeISO=(d=new Date())=>`${d.getFullYear()}-${p2(d.getMonth()+1)}-${p2(d.getDate())}`;

// g = ganhos, d = despesas reais, p = poupado. Poupança não é despesa: continua a ser seu.
export function calcMes(tx,mes){
  let g=0,d=0,p=0;
  tx.filter(t=>t.data?.startsWith(mes)).forEach(t=>{if(t.tipo==="ganho")g+=t.valor;else if(slug(t.categoria)==="poupanca")p+=t.valor;else d+=t.valor});
  return{g,d,p};
}

export function gastoPorId(tx,mes){
  const m={};
  tx.filter(t=>t.data?.startsWith(mes)&&t.tipo==="despesa").forEach(t=>{const k=slug(t.categoria);m[k]=(m[k]||0)+t.valor});
  return m;
}

// Quanto sobra nos limites variáveis e quanto pode gastar por dia (só no mês actual).
export function folga(tx,cats,mes,hoje=new Date()){
  const sp=gastoPorId(tx,mes);
  const rest=cats.filter(c=>c.tipo==="despesa"&&c.limite>0&&!FIXAS.includes(c.id))
    .reduce((s,c)=>s+Math.max(0,c.limite-(sp[c.id]||0)),0);
  const atual=hojeISO(hoje).slice(0,7)===mes;
  const dias=atual?new Date(hoje.getFullYear(),hoje.getMonth()+1,0).getDate()-hoje.getDate()+1:null;
  return{rest,dias,dia:dias?rest/dias:null};
}

// Conselhos baseados em regras (texto simples, sem HTML).
export function dicas(tx,cats,mes,fmt){
  const{g,d}=calcMes(tx,mes),sp=gastoPorId(tx,mes),out=[];
  cats.filter(c=>c.tipo==="despesa"&&c.limite>0).forEach(c=>{
    const v=sp[c.id]||0,p=v/c.limite;
    if(p>1)out.push(`Passou o limite de ${c.nome} em ${fmt(v-c.limite)}. Vale a pena travar nesta categoria até ao fim do mês.`);
    else if(p>=.8)out.push(`Já usou ${Math.round(p*100)}% do limite de ${c.nome}. Sobram ${fmt(c.limite-v)}.`);
  });
  const pc=cats.find(c=>c.id==="poupanca");
  if(pc&&pc.limite>0&&!(sp.poupanca>0)&&g>d)out.push(`Ainda não reservou a poupança deste mês (${fmt(pc.limite)}). Pagar-se a si primeiro protege o objectivo.`);
  const taxa=g?(g-d)/g:0;
  if(g&&taxa<.1)out.push(`Está a guardar só ${Math.round(taxa*100)}% do que ganha. Uma meta saudável é 20%, ou seja ${fmt(g*.2)} por mês.`);
  const dh=new Date();
  if(hojeISO(dh).slice(0,7)===mes&&dh.getDate()>=5){
    const vs=cats.filter(c=>c.tipo==="despesa"&&c.limite>0&&!FIXAS.includes(c.id)),lim=vs.reduce((s,c)=>s+c.limite,0),gv=vs.reduce((s,c)=>s+(sp[c.id]||0),0);
    const proj=gv/dh.getDate()*new Date(dh.getFullYear(),dh.getMonth()+1,0).getDate();
    if(lim&&proj>lim)out.push(`Ao ritmo actual vai gastar cerca de ${fmt(proj)} em gastos variáveis, acima dos seus limites (${fmt(lim)}). Reduza o ritmo diário.`);
  }
  if(!out.length)out.push(g||d?"Está tudo dentro dos limites. Continue assim.":"Registe o primeiro ganho e a primeira despesa para eu começar a acompanhar o mês.");
  return out.slice(0,3);
}

// Texto livre -> acção estruturada. Na fase 2 o Claude (tool use) devolve este mesmo formato.
const num=s=>parseFloat(String(s).replace(/[.\s]/g,""));
export function interpretar(texto){
  const t=texto.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
  const lm=t.match(/limite\s+(?:de\s+|do\s+|da\s+)?([a-z]+)\s+(?:de\s+)?(\d[\d.\s]*)/);
  if(lm)return{acao:"limite",categoria:lm[1],valor:num(lm[2])};
  if(/como estou|resumo|balanco/.test(t))return{acao:"resumo"};
  const m=t.match(/(\d{1,3}(?:[.\s]\d{3})+|\d+)/);
  if(/posso gastar|hoje/.test(t)&&!m)return{acao:"hoje"};
  if(!m)return{acao:null};
  const ganho=/recebi|salario|ganhei|biscate|entrou/.test(t);
  let categoria="Outros";
  if(ganho)categoria=/salario/.test(t)?"Salário":"Biscates";
  else if(/almoco|jantar|comida|mercado|pao|lanche|cafe/.test(t))categoria="Alimentação";
  else if(/chapa|taxi|txopela|combust|gasolina|transporte/.test(t))categoria="Transporte";
  else if(/cinema|cerveja|festa|saida|jogo|passeio/.test(t))categoria="Lazer";
  else if(/renda|luz|agua|internet|credelec/.test(t))categoria="Renda";
  return{acao:"registar",tipo:ganho?"ganho":"despesa",valor:num(m[1]),categoria,descricao:texto.trim()};
}

// Últimos n meses (ganhos, despesas, poupado) para o gráfico de tendência.
export function serie(tx,mes,n=6){
  const[y,m]=mes.split("-").map(Number),out=[];
  for(let i=n-1;i>=0;i--){const dt=new Date(y,m-1-i,1),k=`${dt.getFullYear()}-${p2(dt.getMonth()+1)}`;out.push({mes:k,...calcMes(tx,k)})}
  return out;
}

// Saúde financeira 0-100: poupança (40) + disciplina nos limites (30) + reserva de emergência (30).
export function saude(tx,cats,mes){
  const{g,d}=calcMes(tx,mes),sp=gastoPorId(tx,mes),taxa=g?(g-d)/g:0;
  const cl=cats.filter(c=>c.tipo==="despesa"&&c.limite>0);
  const disc=cl.length?cl.filter(c=>(sp[c.id]||0)<=c.limite).length/cl.length:.5;
  let patr=0;tx.forEach(t=>{if(t.data?.slice(0,7)<=mes){if(t.tipo==="ganho")patr+=t.valor;else if(slug(t.categoria)!=="poupanca")patr-=t.valor}});
  const s3=serie(tx,mes,3).filter(x=>x.d>0),med=s3.length?s3.reduce((a,x)=>a+x.d,0)/s3.length:0;
  const meses=med?Math.max(0,patr)/med:0;
  const pts=Math.round(Math.min(40,Math.max(0,taxa/.2*40))+disc*30+Math.min(30,meses/3*30));
  return{pts,taxa,disc,meses,nivel:pts>=75?"Excelente":pts>=50?"Boa":pts>=30?"A melhorar":"Atenção"};
}

// Progresso de uma meta: o valor poupado é a soma das transacções com metaId (sem duplicar dados).
export function metaInfo(m,tx,hoje=new Date()){
  const atual=tx.filter(t=>t.metaId===m.id).reduce((s,t)=>s+t.valor,0);
  const[y,mm]=(m.prazo||hojeISO(hoje).slice(0,7)).split("-").map(Number);
  const meses=Math.max(1,(y-hoje.getFullYear())*12+(mm-1-hoje.getMonth())+1),falta=Math.max(0,m.alvo-atual);
  return{atual,falta,meses,mensal:falta/meses,pct:Math.min(100,m.alvo?atual/m.alvo*100:0)};
}
