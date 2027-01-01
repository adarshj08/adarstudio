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
