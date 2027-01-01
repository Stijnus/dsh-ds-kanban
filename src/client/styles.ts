/** Plugin-owned stylesheet; every color resolves through Harness theme tokens. */
export const styles = String.raw`
.dsk-root{position:relative;display:flex;flex-direction:column;height:100%;min-height:0;overflow:hidden;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-family:var(--dsw-font-family);font-size:14px}
.dsk-root *{box-sizing:border-box}
.dsk-root button,.dsk-root input,.dsk-root select,.dsk-root textarea{font:inherit;color:inherit;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-2);cursor:pointer}
.dsk-root button:hover{background:var(--dsw-alias-button-tool-bar-hover)}
.dsk-root button:focus-visible,.dsk-root input:focus-visible,.dsk-root select:focus-visible,.dsk-root textarea:focus-visible,.dsk-card:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.dsk-root button:disabled{cursor:not-allowed;opacity:.55}
.dsk-panel-count{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;min-width:16px;height:16px;border-radius:999px;padding:0 4px;background:var(--dsw-alias-state-warn-primary);color:var(--dsw-alias-label-primary-inverted);font-size:10px;font-weight:600;line-height:16px;font-variant-numeric:tabular-nums;text-align:center}
.dsk-panel-count:not([data-wide]){width:6px;min-width:6px;height:6px;padding:0;border-radius:50%;font-size:0;line-height:0}
.dsk-panel-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.dsk-topbar{flex-shrink:0;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:16px 24px 16px calc(24px + var(--dsh-frame-leading-clearance,0px));border-bottom:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1)}
[data-platform='darwin'] .dsk-topbar{padding-top:calc(16px + var(--dsh-frame-top-clearance,0px))}
[data-windows-titlebar] .dsk-topbar{padding-top:calc(16px + var(--dsh-frame-top-clearance,0px))}
.dsk-topbar-lead{display:flex;flex:none;align-items:center;gap:14px;min-width:0}
.dsk-topbar-title{min-width:0}
.dsk-topbar h1{margin:0;font-size:20px;letter-spacing:-.5px;line-height:28px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsk-topbar nav{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:7px}
.dsk-topbar button{display:inline-flex;min-height:34px;align-items:center;gap:6px;padding:6px 10px}
.dsk-disconnected,.dsk-persistence{display:block;margin-top:3px;color:var(--dsw-alias-state-warn-label);font-size:12px}
.dsk-error-banner{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:10px 18px 0;border:1px solid var(--dsw-alias-state-error-primary);border-radius:10px;padding:8px 12px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-state-error-primary);font-size:12px}
.dsk-error-banner button{min-height:28px;padding:4px 10px}
.dsk-stats{flex-shrink:0;display:flex;overflow-x:auto;gap:8px;padding:12px 24px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.dsk-stat{border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-2);display:flex;min-width:116px;flex:1;flex-direction:column;align-items:flex-start;padding:10px 12px;text-align:left}
.dsk-stats button[aria-pressed=true]{border-color:var(--dsw-alias-brand-primary)}
.dsk-stats strong{font-size:22px;line-height:26px;font-variant-numeric:tabular-nums;letter-spacing:-.6px}.dsk-stats span{margin-top:2px;color:var(--dsw-alias-label-secondary);font-size:11px}
.dsk-filters{flex-shrink:0;display:flex;flex-wrap:wrap;align-items:flex-end;gap:12px;padding:12px 24px;border-bottom:1px solid var(--dsw-alias-border-l1);max-height:38vh;overflow:auto;background:var(--dsw-alias-bg-layer-1)}
.dsk-filters label{display:flex;min-width:130px;flex-direction:column;gap:4px;color:var(--dsw-alias-label-secondary);font-size:11px}
.dsk-filters label>span{white-space:nowrap}.dsk-filters input,.dsk-filters select,.dsk-modal input,.dsk-modal select,.dsk-modal textarea{min-height:34px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:6px 9px;background:var(--dsw-specific-input-major)}
.dsk-filters .dsk-search{min-width:240px;flex:1}.dsk-filters .dsk-check{min-width:max-content;flex-direction:row;align-items:center;padding-bottom:8px;color:var(--dsw-alias-label-primary)}
.dsk-filters .dsk-check input{min-height:auto}
.dsk-board-scroll{flex:1;min-height:0;overflow:auto;padding:20px 24px 28px;overscroll-behavior:contain;scroll-padding:20px}
.dsk-columns{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(272px,1fr);gap:16px;align-items:start}
.dsk-column{min-height:180px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 3%,var(--dsw-alias-bg-base))}
.dsk-column>header{display:flex;align-items:center;justify-content:space-between;padding:14px 12px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.dsk-column h2{margin:0;font-size:13px;font-weight:650}.dsk-column>header>span{min-width:22px;border-radius:10px;padding:2px 6px;background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-secondary);font-size:11px;text-align:center}
.dsk-card-list{display:flex;flex-direction:column;gap:12px;padding:10px}
.dsk-show-more{width:100%;min-height:36px;border-style:dashed}
.dsk-card{border:1px solid var(--dsw-alias-border-l2);border-left:3px solid var(--dsh-card-status);border-radius:10px;padding:14px;background:var(--dsw-alias-bg-layer-2);cursor:pointer;box-shadow:0 1px 2px var(--dsw-alias-bg-mask-1)}
.dsk-card[data-card-column=inbox]{--dsh-card-status:var(--dsw-alias-label-secondary)}
.dsk-card[data-card-column=ready]{--dsh-card-status:var(--dsw-alias-state-business-primary)}
.dsk-card[data-card-column=running]{--dsh-card-status:var(--dsw-alias-brand-text)}
.dsk-card[data-card-column=waiting]{--dsh-card-status:var(--dsw-alias-state-warn-primary)}
.dsk-card[data-card-column=blocked]{--dsh-card-status:var(--dsw-alias-state-error-primary)}
.dsk-card[data-card-column=idle]{--dsh-card-status:var(--dsw-alias-label-secondary)}
.dsk-card[data-card-column=done]{--dsh-card-status:var(--dsw-alias-state-success-primary)}
.dsk-card:hover{border-color:var(--dsw-alias-border-l3);border-left-color:var(--dsh-card-status)}
.dsk-card[draggable=true]{cursor:grab}.dsk-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:7px}.dsk-card-head strong{min-width:0;overflow-wrap:anywhere;font-size:14px;line-height:20px}
.dsk-status{flex:none;border-radius:8px;padding:2px 5px;background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-secondary);font-size:10px}
.dsk-status-inbox{color:var(--dsw-alias-label-secondary)}.dsk-status-ready{color:var(--dsw-alias-state-business-primary)}.dsk-status-running{color:var(--dsw-alias-brand-text)}.dsk-status-waiting{color:var(--dsw-alias-state-warn-label)}.dsk-status-blocked{color:var(--dsw-alias-state-error-primary)}.dsk-status-idle{color:var(--dsw-alias-label-secondary)}.dsk-status-done{color:var(--dsw-alias-state-success-primary);color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 55%,var(--dsw-alias-label-primary))}
.dsk-card-sub{margin-top:5px;overflow:hidden;color:var(--dsw-alias-label-tertiary);font-size:11px;text-overflow:ellipsis;white-space:nowrap}
.dsk-card-badges{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px}.dsk-card-badges span{border-radius:5px;padding:3px 5px;background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-secondary);font-size:11px}.dsk-card-badges span[data-warning=true]{background:var(--dsw-alias-state-warn-tertiary);color:var(--dsw-alias-state-warn-label)}
.dsk-card-badges span[data-finished=true]{background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 14%,var(--dsw-alias-bg-layer-2));color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 50%,var(--dsw-alias-label-primary));font-weight:600}
.dsk-context-bar{height:4px;margin-top:8px;border-radius:2px;background:var(--dsw-alias-bg-layer-3);overflow:hidden}
.dsk-context-bar>span{display:block;height:100%;border-radius:2px}
.dsk-context-bar>span[data-tone=ok]{background:var(--dsw-alias-state-success-primary)}
.dsk-context-bar>span[data-tone=warn]{background:var(--dsw-alias-state-warn-primary)}
.dsk-context-bar>span[data-tone=critical]{background:var(--dsw-alias-state-error-primary)}
.dsk-agents{display:flex;flex-direction:column;gap:6px;margin-top:8px;font-size:11px}.dsk-agents button{padding:5px;white-space:normal;text-align:left}.dsk-agent-filters{display:flex;flex-wrap:wrap;gap:4px}.dsk-agent-filters button[aria-pressed=true]{border-color:var(--dsw-alias-brand-primary)}.dsk-agent-list{display:flex;flex-direction:column;gap:8px;margin-top:8px}.dsk-agent-row{display:flex;flex-direction:column;gap:5px;border-left:2px solid var(--dsw-alias-border-l2);padding-left:8px;overflow-wrap:anywhere}.dsk-agent-row p{margin:0}.dsk-agent-row>span{color:var(--dsw-alias-label-secondary)}
.dsk-goal{display:flex;flex-direction:column;gap:5px;margin-top:8px;padding-top:8px;border-top:1px solid var(--dsw-alias-border-l1);font-size:11px;overflow-wrap:anywhere}
.dsk-goal p{margin:0;line-height:16px}.dsk-goal>span{color:var(--dsw-alias-label-secondary)}
.dsk-attention{width:100%;margin-top:8px;padding:7px;text-align:left;font-size:11px;white-space:normal}
.dsk-failure{margin:7px 0 0;color:var(--dsw-alias-state-error-primary);font-size:11px;line-height:16px}
.dsk-card-foot{display:flex;align-items:center;justify-content:space-between;gap:5px;margin-top:8px;color:var(--dsw-alias-label-tertiary);font-size:10px}.dsk-card-actions{display:flex;gap:3px}.dsk-card-actions button{display:inline-flex;width:30px;height:30px;align-items:center;justify-content:center;padding:0;border-radius:6px}
.dsk-root[data-density=compact] .dsk-card-list{gap:5px;padding:5px}.dsk-root[data-density=compact] .dsk-card{padding:7px}.dsk-root[data-density=compact] .dsk-card-badges{margin-top:5px}
.dsk-workspace-group{margin-bottom:18px}.dsk-workspace-group>h2{position:sticky;left:0;width:max-content;margin:0 0 8px;font-size:15px}
/* Catch-up rail: the conversations whose agents stopped while another
   conversation was open, kept outside the columns so a status filter cannot
   hide them. Rows wrap instead of scrolling sideways: a row that is scrolled
   out of view cannot be caught up on. */
.dsk-catchup{flex-shrink:0;display:flex;flex-direction:column;gap:8px;padding:12px 24px;border-bottom:1px solid var(--dsw-alias-border-l1);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 5%,var(--dsw-alias-bg-layer-1))}
.dsk-catchup>header{display:flex;align-items:center;gap:8px;min-width:0}
.dsk-catchup>header h2{flex:1 1 auto;min-width:0;margin:0;overflow:hidden;font-size:13px;font-weight:650;letter-spacing:-.1px;text-overflow:ellipsis;white-space:nowrap}
.dsk-catchup-count{flex:none;border-radius:10px;padding:2px 7px;background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-secondary);font-size:11px;font-variant-numeric:tabular-nums}
.dsk-catchup>header button{flex:none;min-height:32px;padding:4px 10px;font-size:11px}
.dsk-catchup-all{border-style:dashed}
.dsk-catchup-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(248px,1fr));gap:8px;margin:0;padding:2px 0 0;list-style:none}
.dsk-catchup-list>li{min-width:0}
.dsk-catchup-card{display:flex;width:100%;height:100%;flex-direction:column;align-items:flex-start;gap:2px;padding:10px 12px;border-radius:10px;background:var(--dsw-alias-bg-layer-2);text-align:left;white-space:normal}
.dsk-catchup-card:hover{border-color:var(--dsw-alias-brand-primary)}
.dsk-catchup-card:active{background:var(--dsw-alias-bg-layer-3)}
.dsk-catchup-card strong{display:-webkit-box;overflow:hidden;font-size:13px;line-height:18px;-webkit-box-orient:vertical;-webkit-line-clamp:2}
.dsk-catchup-meta{max-width:100%;overflow:hidden;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:15px;text-overflow:ellipsis;white-space:nowrap}
.dsk-catchup-what{display:-webkit-box;max-width:100%;overflow:hidden;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:15px;overflow-wrap:anywhere;-webkit-box-orient:vertical;-webkit-line-clamp:1}
.dsk-catchup-time{max-width:100%;overflow:hidden;margin-top:2px;color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 50%,var(--dsw-alias-label-primary));font-size:11px;font-weight:600;font-variant-numeric:tabular-nums;text-overflow:ellipsis;white-space:nowrap}
.dsk-sr-only{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;border:0;clip-path:inset(50%);white-space:nowrap}
.dsk-state{display:grid;min-height:220px;place-items:center;color:var(--dsw-alias-label-secondary)}
.dsk-modal-backdrop{position:absolute;inset:0;z-index:50;display:grid;place-items:center;padding:24px;background:var(--dsw-alias-bg-mask-2)}
.dsk-modal{display:flex;width:min(520px,100%);max-height:calc(100vh - 48px);flex-direction:column;gap:13px;overflow:auto;border:1px solid var(--dsw-alias-border-l2);border-radius:14px;padding:20px;background:var(--dsw-alias-bg-layer-1);box-shadow:0 16px 48px var(--dsw-alias-bg-mask-3)}
.dsk-modal h2,.dsk-modal p{margin:0}.dsk-modal h2{font-size:18px}.dsk-modal p{color:var(--dsw-alias-label-secondary);line-height:20px}.dsk-modal label{display:flex;flex-direction:column;gap:5px;color:var(--dsw-alias-label-secondary);font-size:12px}.dsk-modal textarea{min-height:120px;resize:vertical}.dsk-modal footer{display:flex;justify-content:flex-end;gap:8px;margin-top:3px}.dsk-modal footer button{min-height:34px;padding:6px 12px}.dsk-error{color:var(--dsw-alias-state-error-primary)!important}
.dsk-root .dsk-primary{background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-primary-inverted);border-color:var(--dsw-alias-brand-primary);font-weight:600}
.dsk-stats .dsk-stat:not(button){border-color:transparent;background:transparent;min-width:94px;flex:.8}
.dsk-stats button[aria-pressed=true]{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 8%,var(--dsw-alias-bg-base));box-shadow:inset 0 -2px var(--dsw-alias-brand-primary)}
.dsk-stat[data-status=running] strong{color:var(--dsw-alias-brand-primary)}.dsk-stat[data-status=waiting] strong{color:var(--dsw-alias-state-warn-label)}.dsk-stat[data-status=blocked] strong{color:var(--dsw-alias-state-error-primary)}
.dsk-view-options{flex-basis:100%;min-width:0}.dsk-view-options>summary{width:max-content;cursor:pointer;font-size:12px;font-weight:600;padding:6px 0;color:var(--dsw-alias-label-secondary)}
.dsk-options-grid{display:grid;grid-template-columns:repeat(4,minmax(130px,1fr));gap:12px;padding:12px 0 4px}.dsk-options-grid label{min-width:0}.dsk-options-grid .dsk-check{min-width:0}
.dsk-root summary:focus-visible,.dsk-agent-scroll:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:3px}
.dsk-columns[data-focused]{grid-auto-columns:minmax(0,760px);min-width:0;justify-content:center}.dsk-column-empty{margin:20px 12px;color:var(--dsw-alias-label-tertiary);font-size:12px;text-align:center}
.dsk-agent-summary{display:flex;flex-direction:column;gap:8px;padding-top:10px;border-top:1px solid var(--dsw-alias-border-l1)}.dsk-agent-summary strong{font-size:12px;font-variant-numeric:tabular-nums}.dsk-agent-summary button{min-height:32px}
.dsk-agent-scroll{max-height:420px;overflow:auto;overscroll-behavior:contain;padding:0 4px 4px 0;scrollbar-gutter:stable}.dsk-agent-scroll .dsk-agent-list{margin-top:4px}
.dsk-agent-row{padding:10px 0 10px 10px;gap:4px;border-left-color:var(--dsw-alias-border-l2);border-bottom:1px solid var(--dsw-alias-border-l1)}
.dsk-root .dsk-agent-name{border:0;background:transparent;padding:0;font-weight:600;font-size:12px;line-height:18px;overflow-wrap:anywhere}
.dsk-agent-row>strong{font-size:10px;line-height:16px;display:flex;align-items:center;gap:5px}.dsk-agent-row>strong:before{content:'';height:6px;width:6px;border-radius:50%;background:var(--dsw-alias-label-tertiary)}
.dsk-agent-row[data-activity=running]>strong:before{background:var(--dsw-alias-state-success-primary)}.dsk-agent-row[data-activity=waiting]>strong:before{background:var(--dsw-alias-state-warn-primary)}
.dsk-agent-mode{font-size:10px}.dsk-agent-details{font-size:11px;color:var(--dsw-alias-label-secondary)}.dsk-agent-details>summary{cursor:pointer;padding:4px 0}.dsk-agent-details>div{display:flex;flex-direction:column;gap:5px;padding:6px 0;overflow-wrap:anywhere}
.dsk-agent-filters{display:flex;flex-wrap:wrap;gap:4px;padding:4px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-base)}.dsk-agent-filters button{flex:1;min-width:65px;text-align:center;font-size:10px;border-color:transparent}.dsk-agent-filters button[aria-pressed=true]{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 8%,var(--dsw-alias-bg-base));border-color:var(--dsw-alias-border-l2);font-weight:600}
/* min-width:max-content on the column grid below is load-bearing: 78vw is a
   fixed length, so those tracks only reach it once the grid is as wide as its
   own max-content. Dropping it silently collapses mobile columns to 272px. */
@media(max-height:840px){.dsk-catchup{gap:6px;padding:8px 24px}.dsk-catchup-card{padding:8px 10px}}
@media(max-width:900px){.dsk-topbar{align-items:stretch;flex-direction:column}.dsk-topbar nav{justify-content:flex-start}.dsk-filters label{min-width:140px;flex:1}.dsk-filters .dsk-search{min-width:100%}.dsk-board-scroll{padding:16px}.dsk-stats .dsk-stat{min-width:110px}.dsk-options-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.dsk-columns{grid-auto-columns:minmax(272px,78vw);min-width:max-content}}
@media(max-width:560px){.dsk-topbar,.dsk-stats,.dsk-filters,.dsk-catchup{padding-left:12px;padding-right:12px}.dsk-topbar{padding-left:calc(12px + var(--dsh-frame-leading-clearance,0px))}.dsk-topbar nav{gap:6px}.dsk-topbar nav button{min-height:38px}.dsk-filters{gap:8px}.dsk-filters label{min-width:calc(50% - 4px)}.dsk-view-options{min-width:100%}.dsk-options-grid{grid-template-columns:1fr}.dsk-modal-backdrop{padding:10px}.dsk-agent-scroll{max-height:45vh}}
@media(prefers-reduced-motion:reduce){.dsk-root *{scroll-behavior:auto!important;transition:none!important;animation:none!important}}
`
