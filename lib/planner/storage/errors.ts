export class PlannerError extends Error {
  readonly code:string;
  constructor(code:string,message=code){super(message);this.name='PlannerError';this.code=code;}
}
export function ensure(condition:unknown,code:string):asserts condition {if(!condition)throw new PlannerError(code);}
