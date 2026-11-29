"""Cut one-page role variants from the master CV (../Omkar_Khadilkar_CV.tex).

The master is the only place facts live. A variant changes only the line under
the name, the profile, the skill order and which projects appear, in which order.
Run: python3 build.py  (writes <key>.tex and <key>.pdf next to this file)
"""
import re, subprocess, pathlib

HERE = pathlib.Path(__file__).parent
MASTER = (HERE.parent / "Omkar_Khadilkar_CV.tex").read_text()

VARIANTS = {
    "ai-engineering": {
        "title": r"Working student, AI engineering and automation",
        "profile": "M.Sc. student in Big Data and Business Analytics at FOM Essen (average grade 1.8). I build AI pipelines that know when they are unsure: rules settle the clear cases, an LLM handles only the unclear rest and must cite its source, and every system is scored against hand labels.",
        "skills": ["AI \\& NLP", "Programming", "Data", "Tools", "Languages"],
        "projects": ["Guidance Reconciliation Engine", "Werkbank", "faultline"],
    },
    "data-engineering": {
        "title": r"Working student, data engineering",
        "profile": "M.Sc. student in Big Data and Business Analytics at FOM Essen (average grade 1.8). I build data pipelines that prove their own quality: every record kept or rejected with a reason, quality checks scored on planted errors, and lineage used to trace failures to their cause.",
        "skills": ["Data", "Programming", "Tools", "AI \\& NLP", "Languages"],
        "projects": ["faultline", "fuelcycle", "Guidance Reconciliation Engine"],
    },
    "data-analytics": {
        "title": r"Working student, data analytics",
        "profile": "M.Sc. student in Big Data and Business Analytics at FOM Essen (average grade 1.8). I turn messy public data into checked numbers: cleaned panels, regression with stated limits, and data quality measured rather than assumed.",
        "skills": ["Programming", "Statistics", "Data", "Tools", "Languages"],
        "projects": ["fuelcycle", "Capital Structure of DAX 40 Firms", "Sustainability Commitment Classifier"],
    },
    "data-science": {
        "title": r"Working student, data science",
        "profile": "M.Sc. student in Big Data and Business Analytics at FOM Essen (average grade 1.8). I model with honest evaluation: panel regression, forecasts that abstain when unsure, and results against a baseline, null results included.",
        "skills": ["Statistics", "Programming", "AI \\& NLP", "Languages"],
        "projects": ["Capital Structure of DAX 40 Firms", "ESG Rating Changes", "fuelcycle"],
    },
}

def section(text, name):
    m = re.search(r"\\section\{" + re.escape(name) + r"\}(.*?)(?=\\section\{|\\end\{document\})", text, re.S)
    return m.group(1)

def entries(body):
    parts = re.split(r"(?=\\cventry\{)", body)
    return [p for p in parts if p.startswith("\\cventry")]

def build(key, v):
    tex = MASTER
    tex = re.sub(r"\\title\{.*?\}\n", lambda _: "\\title{" + v["title"] + "}\n", tex, count=1)
    # profile
    prof = section(tex, "Profile")
    tex = tex.replace(prof, "\n\\cvitem{}{" + v["profile"] + "}\n\n", 1)
    # skills in chosen order, Statistics dropped unless listed
    sk = section(tex, "Skills")
    items = {re.match(r"\\cvitem\{(.*?)\}", l).group(1): l for l in sk.strip().splitlines() if l.startswith("\\cvitem")}
    tex = tex.replace(sk, "\n" + "\n".join(items[s] for s in v["skills"]) + "\n\n", 1)
    # projects in chosen order
    pr = section(tex, "Projects")
    es = entries(pr)
    chosen = []
    for name in v["projects"]:
        hit = [e for e in es if name in e.split("}{", 2)[1]]
        assert hit, (key, name)
        chosen.append(hit[0].rstrip() + "\n")
    tex = tex.replace(pr, "\n" + "".join(chosen) + "\n", 1)
    # variants: no Stack bullets (Skills covers them), short grade line
    tex = re.sub(r"\n  \\item Stack: [^\n]*", "", tex)
    tex = re.sub(r"Average grade 1\.8 so far \(49 of 120 ECTS\)\..*?Management 1\.7\.", "Average grade 1.8 so far. Information Security 1.0, Big Data Analytics 1.3, Business Analytics 1.3.", tex, flags=re.S)
    tex = tex.replace(" (K.J. Somaiya College of Engineering)", "")
    tex = tex.replace("\\vspace{-1.5em}", "\\vspace{-2.8em}")
    tex = tex.replace(", sealed held-out split.", ".")
    tex = tex.replace("\\item Fault-injection benchmark: 192 incidents, 8 fault types, 4 dbt projects.\n  \\item On the sealed test, scored once: exact root cause for 72.9\\% of 48 incidents, 3 wrong, 1 false alarm in 10 healthy runs", "\\item Benchmark of 192 injected faults in 4 dbt projects. On the sealed test, scored once: exact root cause for 72.9\\% of 48 incidents, 3 wrong")
    tex = tex.replace(" from Yahoo Finance data. My part:", ". My part:")
    tex = tex.replace(", 2019 to 2024, Refinitiv data. My part:", ", 2019 to 2024. My part:")
    tex = tex.replace("\\item Checks whether companies met the revenue guidance they gave, from 185 SEC releases of 11 companies.\n  \\item Rules settle 181 of 188 items; an LLM decides the other 7 and must quote the filing, or answers ``unverifiable''.", "\\item Checks 185 SEC releases of 11 companies against their revenue guidance: rules settle 181 of 188 items, an LLM the other 7, quoting the filing or answering ``unverifiable''.")
    tex = tex.replace("Finds why a dbt pipeline broke: groups failed tests and anomalies by lineage, tests each suspected cause against the data, and says ``not confirmed'' when none holds.", "Finds why a dbt pipeline broke: traces failures by lineage and tests each suspected cause against the data.")
    # certificates folded into Experience as one line
    ce = section(tex, "Certificates and events")
    tex = tex.replace("\\section{Certificates and events}" + ce, "")
    tex = tex.replace("\\section{Experience}", "\\section{Experience and certificates}")
    tex = tex.replace("alongside full-time study.}\n", "alongside full-time study.}\n\\cvitem{11/2026}{Claude Code 101 and Claude Code in Action, Anthropic Academy}\n", 1)
    tex = tex.replace("% Source of public/cv/Omkar_Khadilkar_CV.pdf (master CV, two pages).", f"% GENERATED by cv/variants/build.py from the master CV. Variant: {key}. Edit the master, not this file.")
    out = HERE / f"{key}.tex"
    out.write_text(tex)
    subprocess.run(["pdflatex", "-interaction=nonstopmode", out.name], cwd=HERE, stdout=subprocess.DEVNULL)
    pages = subprocess.run(["pdfinfo", f"{key}.pdf"], cwd=HERE, capture_output=True, text=True).stdout
    print(key, [l for l in pages.splitlines() if l.startswith("Pages")])

for k, v in VARIANTS.items():
    build(k, v)
