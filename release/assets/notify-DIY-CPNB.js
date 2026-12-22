function o(e,n="操作失败，请稍后重试"){const s=e instanceof Error&&e.message?e.message:n;window.dispatchEvent(new CustomEvent("app-error",{detail:s}))}export{o as n};
