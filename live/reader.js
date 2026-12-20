import { franc } from "franc-min";
const pt = {
  "Cited by": "Citado por",
  "Found via": "Encontrado por meio de",
  Cites: "Cita",
  "Led to": "Levou a",
  Supported: "Confirmada",
  Conflicting: "Conflitante",
  Refuted: "Refutada",
  "Conflicting Evidence/Cherrypicking":
    "Evidências conflitantes ou selecionadas",
  "Not Enough Evidence": "Evidências insuficientes",
  Claim: "Afirmação",
  Subclaim: "Subafirmação",
  "Dead end": "Beco sem saída",
  Superseded: "Substituída",
  Verdict: "Veredito",
  Origin: "Origem",
  "Reviewed by the agent": "Analisado pelo agente",
  "Couldn’t copy. Select and copy the report text.":
    "Não foi possível copiar. Selecione e copie o texto do relatório.",
  Finding: "Constatação",
  "Open report": "Abrir relatório",
  "Copy report": "Copiar relatório",
  Dismiss: "Fechar",
  "Origin unresolved": "Origem não identificada",
  checked: "verificado",
  unverified: "não verificado",
  disputed: "contestado",
  supports: "confirma",
  contradicts: "contradiz",
  contextualizes: "contextualiza",
  insufficient: "inconclusivo",
  Source: "Fonte",
  "Pasted text": "Texto colado",
  "Web page": "Página web",
  Image: "Imagem",
  Video: "Vídeo",
  Audio: "Áudio",
  Document: "Documento",
  "Archived copy": "Cópia arquivada",
  "Circulating by": "Em circulação até",
  Thread: "Linha de investigação",
  Evidence: "Evidência",
  "Fact-check": "Checagem",
  Action: "Ação",
  Search: "Busca",
  "Time not stated": "Data não informada",
  "Place not stated": "Local não informado",
  Nodes: "Nós",
  Reset: "Reiniciar",
  "Document saved": "Documento salvo",
  "Quote found": "Trecho encontrado",
  "Quote not found": "Trecho não encontrado",
  "No saved text to compare": "Sem texto salvo para comparar",
  "Download failed": "Falha no download",
  Share: "Compartilhar",
  "Copy link": "Copiar link",
  "Copy code": "Copiar código",
  Copied: "Copiado",
  "Anyone with the link can read the entire investigation, including searches and notes.":
    "Quem tiver o link pode ler toda a investigação, incluindo buscas e notas.",
  "Investigation log": "Registro da investigação",
  "By type": "Por tipo",
  "In order": "Em ordem",
  Connections: "Conexões",
  "Trace the original message": "Rastrear a mensagem original",
  "Check the original claim": "Verificar a alegação original",
  "Review findings": "Revisar os achados",
  "Prepare the report": "Preparar o relatório",
  "Finish the investigation": "Concluir a investigação",
  open: "Abrir",
  continue: "Continuar",
  switch: "Mudar de linha",
  abandon: "Abandonar",
  defer: "Adiar",
  reopen: "Retomar",
  "trace-origin": "Rastrear a origem",
  "follow-citations": "Seguir referências",
  "verify-media": "Verificar mídia",
  "recover-source": "Recuperar fonte",
  "check-independence": "Verificar independência",
  reconstruct: "Reconstituir",
  challenge: "Testar alternativas",
  audit: "Revisar",
  report: "Relatar",
  decompose: "Analisar a alegação",
  "Previous finding": "Resultado anterior",
  "tool calls": "chamadas de ferramentas",
  "Open source": "Abrir fonte",
  "Investigation started": "Investigação iniciada",
  "Checking sources": "Verificando fontes",
  "Investigation failed": "Falha na investigação",
  "Web activity": "Atividade na web",
  Investigating: "Investigando",
  "Saved investigation": "Investigação salva",
  "Waiting for Enter in the terminal": "Aguardando confirmação no terminal",
};
export function reader(report, preference, claim = "") {
  const language =
    preference ??
    report?.language ??
    (franc(report?.facts?.map((f) => f.text).join(" ") || claim) === "por"
      ? "pt"
      : "en");
  const code = new Intl.Locale(language).language;
  const labels =
    code === "pt" ? pt : code === "en" ? {} : (report?.labels ?? {});
  return {
    language,
    code,
    t: (key) => (Object.hasOwn(labels, key) ? labels[key] : key),
  };
}
export function intention(step, t) {
  if (step.reason !== step.event) return step.reason;
  return t(
    {
      draft: "Review findings",
      ready: "Prepare the report",
      finish: "Finish the investigation",
    }[step.event] ?? step.reason,
  );
}
export function scopeLines(scope, t) {
  return [
    scope.restatement,
    [
      scope.time ?? t("Time not stated"),
      scope.place ?? t("Place not stated"),
    ].join(" · "),
    ...scope.claims.map((s, i) => i + 1 + ". " + s),
  ];
}
