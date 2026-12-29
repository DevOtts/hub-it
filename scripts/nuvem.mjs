#!/usr/bin/env node
// Sessão na nuvem (CLAUDE_CODE_REMOTE=true): lá não há hub. Ao fim de cada resposta, as falas da pessoa vão para o repositório PRIVADO de dados dela; o computador do hub busca com puxa.mjs.
// Só grava se tudo isto valer: o repositório de dados está ligado à sessão; ele é privado; TODOS os outros repositórios da sessão estão na lista dele (hub-it.json) e são do mesmo projeto.
// hub-it.json, na raiz do repositório de dados: {"projetos":{"nome-no-hub":["Dono/repositorio"]}}
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { deProjeto, falas } from "./hub-it.mjs";
import { SEGREDO, semDinheiro } from "./limpa.mjs";
const cmd = process.argv[2], e = JSON.parse(fs.readFileSync(0, "utf8")), sid = String(e.session_id || "").replace(/[^\w-]/g, "");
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
    git("fetch", "-q", "origin", "main"); git("reset", "-q", "--hard", "FETCH_HEAD");
    const f = path.join(d, "sessoes", s.projeto, sid + ".jsonl"), tem = fs.existsSync(f) ? fs.readFileSync(f, "utf8") : "", novas = T.filter(t => !tem.includes(`"uuid":${JSON.stringify(t.uuid)}`)); if (!novas.length) return 0;
    fs.mkdirSync(path.dirname(f), { recursive: true }); fs.appendFileSync(f, novas.map(t => JSON.stringify(linha(t)) + "\n").join("")); git("add", "--", path.relative(d, f));
    git("-c", "user.name=hub-it", "-c", "user.email=hub-it@users.noreply.github.com", "-c", "commit.gpgsign=false", "commit", "-q", "--no-verify", "-m", `${s.projeto}: ${novas.length} fala(s)`);
    try { git("push", "-q", "origin", "HEAD:main"); return novas.length; } catch (x) { if (i >= 3) throw x; }
  }
}
const conversa = () => { try { return falas(fs.readFileSync(e.transcript_path, "utf8").split("\n").flatMap(l => { try { return [JSON.parse(l)]; } catch { return []; } })); } catch { return []; } };
if (cmd === "fim") { const s = situa(); if (s.nao) console.error(new Date().toISOString(), "não gravou:", s.nao); else { await new Promise(o => setTimeout(o, +process.env.HUBIT_ESPERA || 800)); envia(s, conversa()); } }
else if (cmd === "pergunta") {
  const P = deProjeto(e.prompt); if (P) e.prompt = P.map(x => x.fala).join("\n");
  const c = /^\s*\/(?:hub-it:)?hub-it(?:\s+([\s\S]*))?$/.exec(e.prompt || ""), tag = /<command-name>\/?(hub-it:)?hub-it<\/command-name>/.test(e.prompt || ""); if (!c && !tag) process.exit(0);
  const txt = ((c ? c[1] : /<command-args>([\s\S]*?)<\/command-args>/.exec(e.prompt)?.[1]) || "").trim(), s = situa(); let m;
  try {
    if (s.nao) m = `Sessão na nuvem: NADA é guardado, porque ${s.nao}.${txt ? " O texto do comando NÃO foi guardado." : ""}`;
    else if (txt && (SEGREDO.test(txt) || txt.length > 1500)) m = "O texto do comando NÃO foi guardado: parece conter senha ou chave, ou passa de 1500 letras.";
    else { envia(s, [...conversa(), ...(txt ? [{ uuid: createHash("sha256").update(sid + txt).digest("hex").slice(0, 16), em: new Date().toISOString(), antes: "", fala: txt, depois: "", pedido: true }] : [])]); m = `Sessão na nuvem, projeto ${s.projeto}: as falas até aqui estão no repositório privado de dados.${txt ? " O texto do comando foi guardado." : ""} Elas entram no hub quando o computador da pessoa buscar. Daqui não dá para ver o que já foi registrado no hub.`; }
  } catch (x) { m = `O envio FALHOU e nada novo foi guardado: ${String(x.stderr || x.message).split("\n")[0].replace(/:\/\/[^@\s]+@/, "://").slice(0, 160)}`; }
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "UserPromptSubmit", additionalContext: `[hub-it] SITUAÇÃO. ${m}` } }));
}
