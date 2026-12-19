import fs from 'node:fs/promises';
export async function synthesizePaid(text,config,file) {
  let response;
  if(config.provider==='elevenlabs') {
    const key=process.env.ELEVENLABS_API_KEY, voice=config.elevenVoiceId;
    if(!key||!voice||!/^[a-zA-Z0-9]+$/.test(voice)) throw Error('Set ELEVENLABS_API_KEY and elevenVoiceId');
    response=await fetch('https://api.elevenlabs.io/v1/text-to-speech/'+voice,{
      method:'POST',headers:{'xi-api-key':key,'content-type':'application/json',accept:'audio/mpeg'},
      body:JSON.stringify({text,model_id:'eleven_multilingual_v2'}),signal:AbortSignal.timeout(60000)
    });
    if(!response.ok) throw Error('ElevenLabs HTTP '+response.status);
    await fs.writeFile(file,Buffer.from(await response.arrayBuffer()));return;
  }
  const key=process.env.GEMINI_API_KEY;
  if(!key) throw Error('Set GEMINI_API_KEY');
  response=await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent',{
    method:'POST',headers:{'x-goog-api-key':key,'content-type':'application/json'},
    body:JSON.stringify({contents:[{parts:[{text}]}],generationConfig:{responseModalities:['AUDIO'],speechConfig:{voiceConfig:{prebuiltVoiceConfig:{voiceName:config.geminiVoice||'Kore'}}}}}),
    signal:AbortSignal.timeout(60000)
  });
  if(!response.ok) throw Error('Gemini HTTP '+response.status);
  const data=await response.json(), part=data.candidates?.[0]?.content?.parts?.find(p=>p.inlineData);
  if(!part) throw Error('Gemini returned no audio');
  const pcm=Buffer.from(part.inlineData.data,'base64'), h=Buffer.alloc(44);
  h.write('RIFF');h.writeUInt32LE(36+pcm.length,4);h.write('WAVEfmt ',8);h.writeUInt32LE(16,16);
  h.writeUInt16LE(1,20);h.writeUInt16LE(1,22);h.writeUInt32LE(24000,24);h.writeUInt32LE(48000,28);
  h.writeUInt16LE(2,32);h.writeUInt16LE(16,34);h.write('data',36);h.writeUInt32LE(pcm.length,40);
  // FFmpeg detects the WAV container from its header.
  await fs.writeFile(file,Buffer.concat([h,pcm]));
}
