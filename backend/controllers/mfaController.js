'use strict';
const mfa=require('../services/mfa');const cookies=require('../services/cookies');
const run=action=>(req,res,next)=>Promise.resolve().then(()=>action(req,res)).catch(next);
exports.setup=run(async(req,res)=>res.json(await mfa.setup(req.body.challengeToken)));
exports.verify=run(async(req,res)=>cookies.send(res,await mfa.verify(req.body.challengeToken,req.body.code)));
exports.recover=run(async(req,res)=>{const result=await mfa.recover(req.body.challengeToken,req.body.code);res.clearCookie('lumio_refresh',cookies.options());res.json(result);});
exports.regenerate=run(async(req,res)=>res.json(await mfa.regenerate(req.user.id,req.body.code)));
