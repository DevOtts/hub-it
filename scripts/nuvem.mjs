#!/usr/bin/env node
// Sessão na nuvem (CLAUDE_CODE_REMOTE=true): lá não há hub. Ao fim de cada resposta, as falas da pessoa vão para o repositório PRIVADO de dados dela; o computador do hub busca com puxa.mjs.
// Só grava se tudo isto valer: o repositório de dados está ligado à sessão; ele é privado; TODOS os outros repositórios da sessão estão na lista dele (hub-it.json) e são do mesmo projeto.
// A fala vem do próprio evento (UserPromptSubmit) e fica à espera em ~/.hub-it/espera; a conversa em disco, quando existe, completa o que faltar. Nem toda sessão na nuvem tem esse arquivo.
// Cada evento deixa uma linha em ~/.hub-it/hub-it.log, só com motivo e contagem, nunca com o que foi dito.
// hub-it.json, na raiz do repositório de dados: {"projetos":{"nome-no-hub":["Dono/repositorio"]}}
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { deProjeto, falas, gente } from "./hub-it.mjs";
import { SEGREDO, semDinheiro } from "./limpa.mjs";
const cmd = process.argv[2], e = JSON.parse(fs.readFileSync(0, "utf8")), sid = String(e.session_id || "").replace(/[^\w-]/g, "");
const BASE = path.join(os.homedir(), ".hub-it"), F = path.join(BASE, "espera", sid + ".json");
const diz = (motivo, n = {}) => console.error(new Date().toISOString(), cmd, motivo, Object.entries(n).map(([k, v]) => `${k}=${v}`).join(" "));
const erro = x => String(x.stderr || x.message).trim().split("\n")[0].replace(/:\/\/[^@\s]+@/, "://").slice(0, 160);
const espera = () => { try { return JSON.parse(fs.readFileSync(F, "utf8")); } catch { return { falas: [], ultima: "" }; } };
const guarda = o => { fs.mkdirSync(path.dirname(F), { recursive: true, mode: 0o700 }); fs.writeFileSync(F + ".tmp", JSON.stringify(o), { mode: 0o600 }); fs.renameSync(F + ".tmp", F); };
const run = (c, a, o = {}) => execFileSync(c, a, { encoding: "utf8", timeout: 20000, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, GIT_TERMINAL_PROMPT: "0" }, ...o }).trim();
const filhos = d => { try { return fs.readdirSync(d, { withFileTypes: true }).filter(x => x.isDirectory()).map(x => path.join(d, x.name)); } catch { return []; } };
const nome = d => { try { return run("git", ["-C", d, "remote", "get-url", "origin"]).replace(/\.git$/, "").split(/[\/:]/).slice(-2).join("/"); } catch { return ""; } };
function situa() {
  let topo = e.cwd || process.cwd(); try { topo = run("git", ["-C", topo, "rev-parse", "--show-toplevel"]); } catch {}
  const pastas = [...new Set([topo, ...filhos(topo), ...filhos(path.dirname(topo)), ...filhos(os.homedir())])].filter(d => fs.existsSync(path.join(d, ".git"))), dados = pastas.find(d => fs.existsSync(path.join(d, "hub-it.json")) && fs.existsSync(path.join(d, "sessoes")));
  if (!dados) return { nao: "o repositório privado de dados não está ligado a esta sessão" };
  const repo = nome(dados), lista = JSON.parse(fs.readFileSync(path.join(dados, "hub-it.json"), "utf8")).projetos, outros = [...new Set(pastas.filter(d => d !== dados).map(nome))].filter(r => r !== repo);
  if (!outros.length) return { nao: "nenhum repositório de projeto nesta sessão" };
  const ps = outros.map(r => Object.keys(lista).find(p => lista[p].some(x => x.toLowerCase() === r.toLowerCase())));
  if (ps.some(p => !p)) return { nao: "há um repositório fora da lista autorizada nesta sessão" };
  if (new Set(ps).size > 1) return { nao: "esta sessão mistura projetos diferentes" };
  if (!/^[\w-]+$/.test(ps[0])) return { nao: "nome de projeto inválido na lista" };
  return { dados, repo, projeto: ps[0] };
}
const linha = t => ({ uuid: t.uuid, em: t.em, antes: SEGREDO.test(t.antes) ? "" : semDinheiro(t.antes.slice(-2500)), fala: semDinheiro(t.fala.slice(0, 4000)), depois: SEGREDO.test(t.depois) ? "" : semDinheiro(t.depois.slice(0, 800)), ...(t.pedido ? { pedido: true } : {}) });
function envia(s, T) {
  T = T.filter(t => t.uuid && !SEGREDO.test(t.fala)); if (!sid || !T.length) return 0;
  // Confere na hora: se o repositório não estiver privado, ou não der para saber, nada sai.
  if (run("gh", ["api", `repos/${s.repo}`, "--jq", ".private"]) !== "true") throw new Error("o repositório de dados não está privado");
  const url = run("git", ["-C", s.dados, "remote", "get-url", "origin"]), d = path.join(os.homedir(), ".hub-it/dados"), git = (...a) => run("git", ["-C", d, ...a]);
  if (!fs.existsSync(path.join(d, ".git"))) { fs.mkdirSync(path.dirname(d), { recursive: true, mode: 0o700 }); run("git", ["clone", "-q", "--depth", "1", "--branch", "main", url, d]); }
  for (let i = 0; ; i++) {
    git("fetch", "-q", "origin", "main"); git("checkout", "-q", "-B", "main", "FETCH_HEAD");
    const f = path.join(d, "sessoes", s.projeto, sid + ".jsonl"), tem = fs.existsSync(f) ? fs.readFileSync(f, "utf8") : "", novas = T.filter(t => !tem.includes(`"uuid":${JSON.stringify(t.uuid)}`)); if (!novas.length) return 0;
    fs.mkdirSync(path.dirname(f), { recursive: true }); fs.appendFileSync(f, novas.map(t => JSON.stringify(linha(t)) + "\n").join("")); git("add", "--", path.relative(d, f));
    git("-c", "user.name=hub-it", "-c", "user.email=hub-it@users.noreply.github.com", "-c", "commit.gpgsign=false", "commit", "-q", "--no-verify", "-m", `${s.projeto}: ${novas.length} fala(s)`);
    try { git("push", "-q", "origin", "HEAD:main"); return novas.length; } catch (x) { if (i >= 3) throw x; }
  }
}
// Diz também em que estado estava o arquivo da conversa: ausente, vazia ou lida.
function conversa() {
  let t; try { t = fs.readFileSync(e.transcript_path, "utf8"); } catch { return { T: [], disco: e.transcript_path ? "ausente" : "sem-caminho" }; }
  const T = falas(t.split("\n").flatMap(l => { try { return [JSON.parse(l)]; } catch { return []; } })); return { T, disco: !t.trim() ? "vazia" : T.length ? "lida" : "sem-falas" };
}
const so = t => semDinheiro(String(t).slice(0, 4000)).replace(/\s+/g, " ").trim();
// O que o evento trouxe e a conversa em disco não tem. Com as duas fontes, a mesma fala não entra duas vezes.
const junta = (T, E) => [...T, ...E.filter(x => !T.some(t => t.uuid === x.uuid || so(t.fala) === so(x.fala)))];
// Dois envios da mesma máquina nunca mexem na cópia do repositório ao mesmo tempo.
function comTrava(fn) { const d = path.join(BASE, "trava"), fim = Date.now() + 25000; fs.mkdirSync(BASE, { recursive: true, mode: 0o700 }); for (;;) { try { fs.mkdirSync(d); break; } catch { try { if (Date.now() - fs.statSync(d).mtimeMs > 90000) { fs.rmdirSync(d); continue; } } catch {} if (Date.now() > fim) throw new Error("outro envio em andamento"); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50); } } try { return fn(); } finally { fs.rmSync(d, { recursive: true, force: true }); } }
// Manda tudo o que há. Só esvazia a espera do que foi mandado: uma fala que chegou no meio continua nela.
function manda(depois) {
  const s = situa(); if (s.nao) { diz("nao-gravou", { motivo: JSON.stringify(s.nao) }); return { s, n: 0 }; }
  return comTrava(() => {
  const E = espera().falas, c = conversa(), T = junta(c.T, E.map((x, i) => i === E.length - 1 && depois && !x.depois ? { ...x, depois } : x)), segredo = T.filter(t => SEGREDO.test(t.fala)).length;
  const n = envia(s, T); const a = espera(); guarda({ ...a, falas: a.falas.filter(x => !E.some(y => y.uuid === x.uuid)) });
  diz(n ? "enviou" : T.length ? "nada-novo" : "sem-falas", { projeto: s.projeto, conversa: c.disco, espera: E.length, total: T.length, segredo, enviadas: n }); return { s, n }; });
}
async function evento() {
  if (cmd === "inicio") { const s = situa(); diz(s.nao ? "nao-vai-gravar" : "pronto", s.nao ? { motivo: JSON.stringify(s.nao) } : { projeto: s.projeto }); }
  else if (cmd === "fim") { await new Promise(o => setTimeout(o, +process.env.HUBIT_ESPERA || 800)); const u = String(e.last_assistant_message || ""); const r = manda(u); if (!r.s.nao) guarda({ ...espera(), ultima: SEGREDO.test(u) ? "" : semDinheiro(u.slice(-2500)) }); }
  else if (cmd === "sai" || cmd === "atrasadas") { if (cmd === "atrasadas") await new Promise(o => setTimeout(o, +process.env.HUBIT_ATRASO || 120000)); if (espera().falas.length) manda(""); else if (cmd === "sai") diz("nada-em-espera"); }
  else if (cmd === "pergunta") {
    // O recado do coordenador e a mensagem da pessoa podem chegar juntos no mesmo evento: lê cada parte. Um <wake> dentro de uma nota não conta.
    const bruto = String(e.prompt || "").replace(/<note>[\s\S]*?<\/note>/g, ""), w = bruto.search(/(?:@"[^"\n]*"\s*)*<wake[\s>]/), partes = w > 0 ? [bruto.slice(0, w).trim(), bruto.slice(w)].map(deProjeto) : [deProjeto(e.prompt)];
    const P = partes.some(Boolean) ? partes.flatMap(x => x || []).filter((x, i, l) => l.findIndex(y => y.id === x.id) === i) : null, forma = P ? (w > 0 ? "junta" : w === 0 ? "wake" : "recado") : "sessao", cru = String(e.prompt || "").replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, "").trim(); if (P) e.prompt = P.map(x => x.fala).join("\n");
    const c = /^\s*\/(?:hub-it:)?hub-it(?:\s+([\s\S]*))?$/.exec(e.prompt || ""), tag = /<command-name>\/?(hub-it:)?hub-it<\/command-name>/.test(e.prompt || "");
    if (c || tag) {
      const txt = ((c ? c[1] : /<command-args>([\s\S]*?)<\/command-args>/.exec(e.prompt)?.[1]) || "").trim(), s = situa(); let m;
      try {
        if (s.nao) m = `Sessão na nuvem: NADA é guardado, porque ${s.nao}.${txt ? " O texto do comando NÃO foi guardado." : ""}`;
        else if (txt && (SEGREDO.test(txt) || txt.length > 1500)) m = "O texto do comando NÃO foi guardado: parece conter senha ou chave, ou passa de 1500 letras.";
        else {
          if (txt) { const a = espera(), uuid = createHash("sha256").update(sid + txt).digest("hex").slice(0, 16); guarda({ ...a, falas: [...a.falas.filter(x => x.uuid !== uuid), { ...linha({ uuid, em: new Date().toISOString(), antes: "", fala: txt, depois: "" }), pedido: true }] }); }
          manda(""); m = `Sessão na nuvem, projeto ${s.projeto}: as falas até aqui estão no repositório privado de dados.${txt ? " O texto do comando foi guardado." : ""} Elas entram no hub quando o computador da pessoa buscar. Daqui não dá para ver o que já foi registrado no hub.`;
        }
      } catch (x) { diz("falhou", { erro: JSON.stringify(erro(x)) }); m = `O envio FALHOU e nada novo foi guardado: ${erro(x)}`; }
      process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "UserPromptSubmit", additionalContext: `[hub-it] SITUAÇÃO. ${m}` } }));
    } else {
      const s = situa(); if (s.nao) { diz("nao-guardou", { forma, motivo: JSON.stringify(s.nao) }); return; } // sem autorização, a fala nem encosta no disco
      const a = espera(), em = new Date().toISOString(), N = (P ? P.map(x => ({ uuid: x.id, em, antes: x.antes || a.ultima, fala: x.fala, depois: "" })) : gente(cru) ? [{ uuid: createHash("sha256").update(sid + em + cru).digest("hex").slice(0, 16), em, antes: a.ultima, fala: cru, depois: "" }] : []), bons = N.filter(x => x.uuid && !SEGREDO.test(x.fala) && !a.falas.some(y => y.uuid === x.uuid));
      if (bons.length) guarda({ ...a, falas: [...a.falas, ...bons.map(linha)] });
      // Reserva: se o fim da resposta não vier (interrompida, por exemplo), um processo solto manda o que ainda estiver à espera.
      if (bons.length) { const { prompt, ...r } = e, f = spawn(process.execPath, [fileURLToPath(import.meta.url), "atrasadas"], { detached: true, stdio: ["pipe", "ignore", 2] }); f.stdin.end(JSON.stringify(r)); f.unref(); }
      diz(bons.length ? "guardou" : "sem-fala-da-pessoa", { forma, letras: String(e.prompt || "").length, lidas: N.length, guardadas: bons.length });
    }
  }
}
try { await evento(); } catch (x) { diz("falhou", { erro: JSON.stringify(erro(x)) }); }
