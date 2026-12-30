const crypto=require('crypto');const sessions=new Map();
function issue(user){const token=crypto.randomBytes(32).toString('hex');sessions.set(token,{...user,issued:Date.now()});return token;}
function auth(req,res,next){const token=(req.headers.authorization||'').replace(/^Bearer\s+/i,'');const user=sessions.get(token);if(!user)return res.status(401).json({error:'Please sign in again'});req.user=user;next();}
function allow(...roles){return (req,res,next)=>roles.includes(req.user.role)?next():res.status(403).json({error:'Your role is not authorised for this action'});}
function revoke(token){sessions.delete(token);}
module.exports={issue,auth,allow,revoke};
