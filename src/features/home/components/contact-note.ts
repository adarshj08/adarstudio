export const recipient = "adarshkj08@gmail.com";

export function messageBody(name:string,email:string,message:string) {
  return message.trim()+"\n\n"+name.trim()+"\n"+email.trim();
}

export function gmailDraft(name:string,email:string,message:string) {
  const params=new URLSearchParams({
    view:"cm",fs:"1",to:recipient,su:"A note from "+name.trim(),body:messageBody(name,email,message),
  });
  return "https://mail.google.com/mail/?"+params;
}

// Keep ink on the page while omitting crossed-out characters from delivery.
// Offsets use the same UTF-16 units as textarea.selectionStart.
export function noteInk() {
  let text="";
  const crossed:boolean[]=[];
  function edit(value:string,end:number){
    if(value===text) return;
    let prefix=0;
    while(prefix<end && prefix<text.length && text[prefix]===value[prefix]) prefix++;
    let tail=0;
    while(tail<value.length-end && tail<text.length-prefix &&
      text[text.length-tail-1]===value[value.length-tail-1]) tail++;
    crossed.splice(prefix,text.length-prefix-tail,...Array(value.length-prefix-tail).fill(false));
    text=value;
  }
  function strike(start:number,end:number) {
    if(start===end){
      while(end && (crossed[end-1] || /\s/.test(text[end-1]))) end--;
      start=end;
      while(start && !crossed[start-1] && !/\s/.test(text[start-1])) start--;
    }
    if(start===end) return;
    crossed.fill(true,start,end);
    return {start,end};
  }
  function ranges(){
    const result=[];
    for(let i=0;i<crossed.length;i++){
      if(!crossed[i]) continue;
      const start=i;
      while(crossed[i+1]) i++;
      result.push({start,end:i+1});
    }
    return result;
  }
  function clean(){
    let result=text;
    for(const {start,end} of ranges().reverse()){
      const left=result.slice(0,start),right=result.slice(end);
      result=left+(!left || /[ \t]$/.test(left)?right.replace(/^[ \t]+/,""):right);
    }
    return result.trim();
  }
  return {edit,strike,ranges,clean};
}
