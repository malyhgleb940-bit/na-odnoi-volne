const express = require("express");
const crypto = require("crypto");
const path = require("path");

const app = express();
app.use(express.json({limit:"30kb"}));
app.use(express.static(path.join(__dirname,"public")));

const rooms = new Map();
const questions = require("./public/questions.json");

function code(length=6) {
  const chars="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from(crypto.randomBytes(length), b => chars[b % chars.length]).join("");
}
function token() { return crypto.randomBytes(24).toString("hex"); }

app.post("/api/rooms", (req,res) => {
  let roomCode;
  do { roomCode=code(); } while (rooms.has(roomCode));
  const ownerToken=token();
  rooms.set(roomCode,{ownerToken,answers:{creator:null,guest:null},createdAt:Date.now()});
  res.json({ok:true,roomCode,ownerToken});
});

app.get("/api/rooms/:code", (req,res) => {
  const room=rooms.get(String(req.params.code).toUpperCase());
  if(!room) return res.status(404).json({ok:false,error:"Комната не найдена. Проверь код."});
  res.json({ok:true,creatorDone:!!room.answers.creator,guestDone:!!room.answers.guest});
});

app.post("/api/rooms/:code/submit", (req,res) => {
  const room=rooms.get(String(req.params.code).toUpperCase());
  if(!room) return res.status(404).json({ok:false,error:"Комната не найдена."});
  const {role,answers,consent}=req.body||{};
  if(!["creator","guest"].includes(role)) return res.status(400).json({ok:false,error:"Неверная роль."});
  if(consent!==true) return res.status(400).json({ok:false,error:"Нужно подтвердить согласие."});
  if(!Array.isArray(answers)||answers.length!==questions.length||answers.some((v,i)=>!Number.isInteger(v)||v<0||v>3))
    return res.status(400).json({ok:false,error:"Проверь ответы: нужно ответить на все вопросы."});
  if(room.answers[role]) return res.status(409).json({ok:false,error:"Ответы для этой роли уже отправлены."});
  room.answers[role]=answers;
  res.json({ok:true,bothDone:!!room.answers.creator&&!!room.answers.guest});
});

app.get("/api/rooms/:code/result", (req,res) => {
  const room=rooms.get(String(req.params.code).toUpperCase());
  if(!room) return res.status(404).json({ok:false,error:"Комната не найдена."});
  if(req.get("x-owner-token")!==room.ownerToken) return res.status(403).json({ok:false,error:"Результат доступен только создателю комнаты."});
  if(!room.answers.creator||!room.answers.guest) return res.status(409).json({ok:false,error:"Оба участника ещё не завершили тест."});
  const a=room.answers.creator,b=room.answers.guest;
  const categories=[...new Set(questions.map(q=>q.category))];
  const byCategory=categories.map(category=>{
    const ids=questions.map((q,i)=>q.category===category?i:-1).filter(i=>i>=0);
    const score=Math.round(ids.reduce((sum,i)=>sum+(3-Math.abs(a[i]-b[i]))/3,0)/ids.length*100);
    return {category,score,count:ids.length};
  });
  const overall=Math.round(byCategory.reduce((s,c)=>s+c.score*c.count,0)/questions.length);
  const same=questions.map((q,i)=>({question:q.text,category:q.category,same:a[i]===b[i]}));
  res.json({ok:true,overall,byCategory,sameCount:same.filter(x=>x.same).length,questions:same});
});

app.get("*",(req,res)=>res.sendFile(path.join(__dirname,"public","index.html")));
const PORT=process.env.PORT||3000;
app.listen(PORT,"0.0.0.0",()=>console.log("Compatibility test running on "+PORT));