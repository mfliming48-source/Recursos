// Motor do mentor: funções puras, sem Firebase nem DOM.
// A IA só interpreta e explica; todos os números vêm daqui.
// Estas funções e o formato de interpretar() são o contrato a replicar em Kotlin / Cloud Functions.

export const slug=s=>s.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"outros";
export const isoLocal=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const FIXAS=["renda","poupanca"]; // não entram no limite diário

export function calcMes(tx,mes){
  let g=0,d=0;
  tx.filter(t=>t.data?.startsWith(mes)).forEach(t=>t.tipo==="ganho"?g+=t.valor:d+=t.valor);
  return{g,d};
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
  const atual=isoLocal(hoje).slice(0,7)===mes;
  const dias=atual?new Date(hoje.getFullYear(),hoje.getMonth()+1,0).getDate()-hoje.getDate()+1:null;
  return{rest,dias,dia:dias?rest/dias:null};
}

// Projecção das despesas no fim do mês: fixas ficam como estão, as variáveis seguem o ritmo diário.
export function projecao(tx,mes,hoje=new Date()){
  if(isoLocal(hoje).slice(0,7)!==mes)return null;
  const sp=gastoPorId(tx,mes),fixas=FIXAS.reduce((s,k)=>s+(sp[k]||0),0),{d}=calcMes(tx,mes);
  return fixas+(d-fixas)/hoje.getDate()*new Date(hoje.getFullYear(),hoje.getMonth()+1,0).getDate();
}

// Nota 0-100: metade pelos limites respeitados, metade pela poupança (20% dos ganhos = nota máxima).
export function saude(tx,cats,mes){
  const{g,d}=calcMes(tx,mes);if(!g&&!d)return null;
  const sp=gastoPorId(tx,mes),ls=cats.filter(c=>c.tipo==="despesa"&&c.limite>0);
  const ok=ls.length?ls.filter(c=>(sp[c.id]||0)<=c.limite).length/ls.length:1;
  return Math.round(ok*50+(g?Math.max(0,Math.min(1,(g-d)/g/.2)):0)*50);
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
  const pr=projecao(tx,mes);if(pr&&g&&pr>g)out.unshift(`A este ritmo vai gastar cerca de ${fmt(pr)} até ao fim do mês, acima dos ${fmt(g)} que ganhou. Corte nos gastos variáveis.`);
  if(!out.length)out.push(g||d?"Está tudo dentro dos limites. Continue assim.":"Registe o primeiro ganho e a primeira despesa para eu começar a acompanhar o mês.");
  return out.slice(0,3);
}

// Texto livre -> acção estruturada. Na fase 2 o Claude (tool use) devolve este mesmo formato.
const num=s=>parseFloat(String(s).replace(/[.\s]/g,"").replace(",","."));
export function interpretar(texto){
  const t=texto.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
  const lm=t.match(/limite\s+(?:de\s+|do\s+|da\s+)?([a-z]+)\s+(?:de\s+)?(\d[\d.\s]*)/);
  if(lm)return{acao:"limite",categoria:lm[1],valor:num(lm[2])};
  if(/como estou|resumo|balanco/.test(t))return{acao:"resumo"};
  const m=t.match(/(\d{1,3}(?:[.\s]\d{3})+(?:,\d{1,2})?|\d+(?:,\d{1,2})?)/);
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
