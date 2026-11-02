import WebSocket from 'ws';

export async function openaiVoice(text:string,voice:string,signal:AbortSignal):Promise<Buffer>{
  const key=process.env.OPENAI_API_KEY;
  if(!key){throw new Error('Set OPENAI_API_KEY in .env.local and restart Studio to enable AI voice. Codex/Claude sign-in does not configure speech access.');}
  if(!['marin','cedar','coral','alloy','sage'].includes(voice)){throw new Error('Unsupported voice');}
  if(signal.aborted){throw new Error('Cancelled');}
  return new Promise((resolve,reject)=>{
    const ws=new WebSocket('wss://api.openai.com/v1/realtime?model=gpt-realtime-2.1-mini',{headers:{Authorization:`Bearer ${key}`},maxPayload:8_000_000});
    const chunks:Buffer[]=[];let bytes=0;let finished=false;
    const timer=setTimeout(()=>finish(new Error('AI voice timed out')),120000);
    function finish(error?:Error){
      if(finished){return;}finished=true;clearTimeout(timer);signal.removeEventListener('abort',cancel);ws.close();
      if(error){reject(error);}else{resolve(Buffer.concat(chunks));}
    }
    const cancel=()=>finish(new Error('Cancelled'));signal.addEventListener('abort',cancel,{once:true});
    ws.on('open',()=>ws.send(JSON.stringify({type:'session.update',session:{type:'realtime',output_modalities:['audio'],
      instructions:'You are a narrator. Read the supplied text exactly. No introduction, additions or commentary. Calm, clear educational delivery.',
      audio:{output:{format:{type:'audio/pcm',rate:24000},voice}}}})));
    ws.on('message',raw=>{
      try{
        const event=JSON.parse(raw.toString());
        if(event.type==='session.updated'){
          ws.send(JSON.stringify({type:'conversation.item.create',item:{type:'message',role:'user',content:[{type:'input_text',text:`Read this narration exactly:\n${text}`}]}}));
          ws.send(JSON.stringify({type:'response.create',response:{output_modalities:['audio']}}));
        }
        if(event.type==='response.output_audio.delta'){
          const chunk=Buffer.from(event.delta,'base64');bytes+=chunk.length;
          if(bytes>24000*2*180){finish(new Error('Generated voice exceeded 3 minutes'));return;}
          chunks.push(chunk);
        }
        if(event.type==='error'){finish(new Error(event.error?.message??'AI voice failed'));}
        if(event.type==='response.done'){
          if(event.response?.status!=='completed'||!bytes){finish(new Error('AI voice returned no completed audio'));}
          else{finish();}
        }
      }catch(e){finish(e as Error);}
    });
    ws.on('error',e=>finish(e));
    ws.on('close',()=>{if(!finished){finish(new Error('AI voice connection ended before audio completed'));}});
  });
}
