"""Cut role variants (two pages at most, German norm) from the master CV (../Omkar_Khadilkar_CV.tex).

The master is the only place facts live. A variant changes only the line under
the name, the profile, the skill order and which projects appear, in which order.
Run: python3 build.py           public variants (no photo, address, birth date)
     python3 build.py private   application variants (needs ../private/details.tex)
Writes <key>.tex and <key>.pdf (or <key>_private.pdf) next to this file. PDFs are gitignored.
"""
import re, subprocess, pathlib, sys

HERE = pathlib.Path(__file__).parent
MASTER = (HERE.parent / "Omkar_Khadilkar_CV.tex").read_text()
PRIVATE = len(sys.argv) > 1 and sys.argv[1] == "private"

VARIANTS = {
    "ai-engineering": {
        "title": r"Working student, AI engineering and automation\\M.Sc. student, Big Data and Business Analytics",
        "profile": "M.Sc. student in Big Data and Business Analytics at FOM Essen (average grade 1.8). I build AI pipelines that know when they are unsure: rules settle the clear cases, an LLM handles only the unclear rest and must cite its source. Results: 97.9\\% accuracy on 188 blind hand labels (Guidance Reconciliation Engine); 95.8\\% on the orders Werkbank routes alone.",
        "skills": ["AI \\& NLP", "Programming", "Data", "Tools"],
        "projects": ["Guidance Reconciliation Engine", "Werkbank", "faultline", "Sustainability Commitment Classifier"],
    },
    "data-engineering": {
        "title": r"Working student, data engineering\\M.Sc. student, Big Data and Business Analytics",
        "profile": "M.Sc. student in Big Data and Business Analytics at FOM Essen (average grade 1.8). I build data pipelines that prove their own quality: every record kept or rejected with a reason, checks scored on planted errors, lineage used to trace failures. Results: 584 of 586 planted errors caught (fuelcycle); exact root cause for 72.9\\% of 48 unseen failures (faultline).",
        "skills": ["Data", "Programming", "Tools", "AI \\& NLP"],
        "projects": ["faultline", "fuelcycle", "Guidance Reconciliation Engine", "Werkbank"],
    },
    "data-analytics": {
        "title": r"Working student, data analytics\\M.Sc. student, Big Data and Business Analytics",
        "profile": "M.Sc. student in Big Data and Business Analytics at FOM Essen (average grade 1.8). I turn messy public data into checked numbers: cleaned panels, regression with stated limits, and data quality measured rather than assumed. Results: 3.3M price records checked with 99.7\\% of planted errors caught (fuelcycle); DAX 40 panel study graded 1.3.",
        "skills": ["Programming", "Statistics", "Data", "Tools"],
        "projects": ["fuelcycle", "Capital Structure of DAX 40 Firms", "Sustainability Commitment Classifier", "Guidance Reconciliation Engine"],
    },
    "data-science": {
        "title": r"Working student, data science\\M.Sc. student, Big Data and Business Analytics",
        "profile": "M.Sc. student in Big Data and Business Analytics at FOM Essen (average grade 1.8). I model with honest evaluation: panel regression, forecasts that abstain when unsure, and results against a baseline, null results included. Results: DAX 40 capital structure study graded 1.3; 97.9\\% vs a 91.5\\% baseline (Guidance Reconciliation Engine).",
        "skills": ["Statistics", "Programming", "AI \\& NLP"],
        "projects": ["Capital Structure of DAX 40 Firms", "ESG Rating Changes", "fuelcycle", "Guidance Reconciliation Engine"],
    },
}

SIGN = re.search(r"\\vspace\{0\.8em\}\n\\cvitem\{\}\{\\cvplace, \\cvdate[^\n]*\n", MASTER).group(0)

def section(text, name):
    m = re.search(r"\\section\{" + re.escape(name) + r"\}(.*?)(?=\\section\{|\\end\{document\})", text, re.S)
    return m.group(1)

def entries(body):
    return [p for p in re.split(r"(?=\\cventry\{)", body) if p.startswith("\\cventry")]

def build(key, v):
    tex = MASTER
    tex = re.sub(r"\\title\{.*?\}\n", lambda _: "\\title{" + v["title"] + "}\n", tex, count=1)
    tex = tex.replace(section(tex, "Profile"), "\n\\cvitem{}{" + v["profile"] + "}\n\n", 1)
    sk = section(tex, "Skills")
    items = {re.match(r"\\cvitem\{(.*?)\}", l).group(1): l for l in sk.strip().splitlines() if l.startswith("\\cvitem")}
    tex = tex.replace(sk, "\n" + "\n".join(items[s] for s in v["skills"]) + "\n\n", 1)
    pr = section(tex, "Projects")
    es = entries(pr)
    chosen = []
    for name in v["projects"]:
        hit = [e for e in es if name in e.split("}{", 2)[1]]
        assert hit, (key, name)
        chosen.append(hit[0].rstrip() + "\n")
    tex = tex.replace(pr, "\n" + "".join(chosen) + "\n", 1)
    # shorter: grade line, no B.Tech college name, compact faultline and GRE bullets
    tex = re.sub(r"Average grade 1\.8 so far \(49 of 120 ECTS\)\..*?Management 1\.7\.", "Average grade 1.8 so far. Information Security 1.0, Big Data Analytics 1.3, Business Analytics 1.3.", tex, flags=re.S)
    tex = tex.replace(" (K.J. Somaiya College of Engineering)", "")
    tex = tex.replace("\\item Built a fault-injection benchmark to score it: 192 incidents, 8 fault types, 4 dbt projects, sealed held-out split.\n  \\item On the sealed test, scored once: exact root cause for 72.9\\% of 48 incidents, 3 wrong, 1 false alarm in 10 healthy runs",
                      "\\item Benchmark of 192 injected faults in 4 dbt projects. On the sealed test, scored once: exact root cause for 72.9\\% of 48 incidents, 3 wrong")
    tex = tex.replace("\\item Checks whether companies met their revenue guidance, from 185 SEC releases of 11 companies.\n  \\item Rules settle 181 of 188 items; an LLM decides the other 7 and must quote the filing, or answers ``unverifiable''.",
                      "\\item Checks 185 SEC releases of 11 companies against their revenue guidance: rules settle 181 of 188 items, an LLM the other 7, quoting the filing or answering ``unverifiable''.")
    tex = tex.replace(" from Yahoo Finance data. My part:", ". My part:").replace(", 2019 to 2024, Refinitiv data. My part:", ", 2019 to 2024. My part:")
    # certificates and events become one line under Languages; keep the signature line
    ce = section(tex, "Certificates and events")
    tex = tex.replace("\\section{Certificates and events}" + ce, "\\cvitem{Certificates}{Claude Code 101 and Claude Code in Action, Anthropic Academy (11/2026)}\n\n" + SIGN + "\n")
    tex = tex.replace("\\section{Languages}", "\\section{Languages and certificates}")
    tex = tex.replace("% Master CV, German format (two pages).", f"% GENERATED by cv/variants/build.py from the master CV. Variant: {key}. Edit the master, not this file.")
    tex = tex.replace("\\input{private/details.tex}", "\\input{../private/details.tex}")
    out = HERE / f"{key}.tex"
    out.write_text(tex)
    job = f"{key}_private" if PRIVATE else key
    cmd = ["pdflatex", "-interaction=nonstopmode", f"-jobname={job}"]
    cmd.append("\\def\\cvprivate{}\\input{" + key + "}" if PRIVATE else out.name)
    for _ in range(2):
        subprocess.run(cmd, cwd=HERE, stdout=subprocess.DEVNULL)
    pages = subprocess.run(["pdfinfo", f"{job}.pdf"], cwd=HERE, capture_output=True, text=True).stdout
    print(job, [l for l in pages.splitlines() if l.startswith("Pages")])

for k, v in VARIANTS.items():
    build(k, v)
