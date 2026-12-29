#!/usr/bin/env node
// No computador do hub: busca o que as sessões da nuvem gravaram no repositório privado de dados e passa pela mesma triagem das sessões locais.
// O repositório vem de "dados" em ~/.config/hub-it.json, por exemplo "Dono/hub-dados". Só entra projeto ligado em entrada/projetos.json e sem "sem_valores".
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { CONFIG, EST, NOME, junta, projetos, semValor, triagem } from "./hub-it.mjs";
const REPO = process.env.HUBIT_DADOS || CONFIG.dados, URL_ = process.env.HUBIT_DADOS_URL || `https://github.com/${REPO}.git`, D = path.join(EST, "nuvem"), F = path.join(EST, "nuvem-lidas.json"), TR = path.join(EST, "nuvem.trava");
const GH = ["/opt/homebrew/bin/gh", "/usr/local/bin/gh"].find(f => fs.existsSync(f)) || "gh", DONO = (REPO || "").split("/")[0], diz = (...a) => console.log(new Date().toISOString(), ...a);
if (!/^[\w.-]+\/[\w.-]+$/.test(REPO || "")) { console.error('ERRO: falta "dados" em ~/.config/hub-it.json'); process.exit(1); }
const CRED = ["-c", "credential.https://github.com.helper=", "-c", `credential.https://github.com.helper=!f(){ test "$1" = get && echo username=${DONO} && k=password && echo "$k=$(${GH} auth token --user ${DONO})"; }; f`];
const git = (...a) => execFileSync("/usr/bin/git", [...CRED, ...a], { encoding: "utf8", timeout: 60000, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } });
fs.mkdirSync(EST, { recursive: true, mode: 0o700 });
try { if (Date.now() - fs.statSync(TR).mtimeMs > 36e5) fs.rmdirSync(TR); } catch {} try { fs.mkdirSync(TR); } catch { process.exit(0); }
try {
  if (!fs.existsSync(path.join(D, ".git"))) git("clone", "-q", URL_, D); git("-C", D, "fetch", "-q", "origin", "main"); git("-C", D, "reset", "-q", "--hard", "FETCH_HEAD");
  let lidas = new Set(); try { lidas = new Set(JSON.parse(fs.readFileSync(F, "utf8"))); } catch {} const P = projetos(), S = path.join(D, "sessoes"); let n = 0, falhou = 0;
  const marca = id => { lidas.add(id); fs.writeFileSync(F + ".tmp", JSON.stringify([...lidas])); fs.renameSync(F + ".tmp", F); };
  for (const p of fs.existsSync(S) ? fs.readdirSync(S) : []) {
    if (!Object.hasOwn(P, p) || !P[p].hubit || P[p].sem_valores) continue;
    for (const f of fs.readdirSync(path.join(S, p)).filter(f => /^[\w-]+\.jsonl$/.test(f))) for (const l of fs.readFileSync(path.join(S, p, f), "utf8").split("\n").filter(Boolean)) {
      let t; try { t = JSON.parse(l); } catch { continue; } if (!/^[\w-]+$/.test(t.uuid || "") || typeof t.fala !== "string" || lidas.has(t.uuid)) continue; const sessao = f.slice(0, -6);
      if (t.pedido) junta(p, { id: t.uuid.slice(0, 8), ev: "achado", o_que: `${NOME} mandou guardar.`, frase: semValor(t.fala, p), em: t.em, sessao, pedido: true, nuvem: true });
      else if (!await triagem({ projeto: p, session_id: sessao, falas: [{ antes: "", depois: "", ...t }] })) { falhou++; continue; } // fica para a próxima vez
      marca(t.uuid); n++;
    }
  }
  if (n || falhou) diz(`${n} fala(s) da nuvem analisadas, ${falhou} para tentar de novo`);
} catch (x) { diz("ERRO:", String(x.stderr || x.message).trim().split("\n")[0].replace(/:\/\/[^@\s]+@/, "://").slice(0, 200)); process.exitCode = 1; } finally { fs.rmSync(TR, { recursive: true, force: true }); }
