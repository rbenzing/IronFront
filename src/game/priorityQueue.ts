/** Stable binary min-heap: equal priorities retain insertion order. */
export class PriorityQueue<T> {
 private heap: {value:T; priority:number; order:number}[]=[];
 private sequence=0;
 get length(){return this.heap.length;}
 private before(a:typeof this.heap[number],b:typeof this.heap[number]){return a.priority<b.priority||(a.priority===b.priority&&a.order<b.order);}
 push(value:T,priority:number){const h=this.heap;const entry={value,priority,order:this.sequence++};let i=h.length;h.push(entry);while(i>0){const p=(i-1)>>1;if(!this.before(entry,h[p]))break;h[i]=h[p];i=p;}h[i]=entry;}
 pop():T|undefined{const h=this.heap;if(!h.length)return undefined;const first=h[0],last=h.pop()!;if(h.length){let i=0;while(i*2+1<h.length){let c=i*2+1;if(c+1<h.length&&this.before(h[c+1],h[c]))c++;if(!this.before(h[c],last))break;h[i]=h[c];i=c;}h[i]=last;}return first.value;}
}
/** Select the minimum score in one pass, preserving the first equal candidate. */
export function minBy<T>(items:Iterable<T>,score:(item:T)=>number):T|undefined{let best:T|undefined;let min=Infinity;for(const item of items){const s=score(item);if(best===undefined||s<min){best=item;min=s;}}return best;}
