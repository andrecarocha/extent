import sys,json
import xml.etree.ElementTree as ET
want={("Plain Bob Doubles"),"Grandsire Doubles","Stedman Doubles","Plain Bob Minor","St Clement's College Bob Minor","Kent Treble Bob Minor","Cambridge Surprise Minor","London Surprise Minor","Plain Bob Triples","Grandsire Triples","Stedman Triples","Plain Bob Major","Cambridge Surprise Major","Double Norwich Court Bob Major","Bristol Surprise Major","Kent Treble Bob Major","Oxford Treble Bob Minor"}
ns="{http://www.cccbr.org.uk/methods/schemas/2007/05/methods}"
out={}
for ms in ET.parse(sys.argv[1]).getroot().iter(ns+"methodSet"):
    p=ms.find(ns+"properties"); 
    for m in ms.findall(ns+"method"):
        t=m.findtext(ns+"title")
        if t in want:
            g=lambda k:(m.findtext(ns+k) or p.findtext(ns+k))
            out[t]={"stage":int(g("stage")),"pn":g("notation"),"lead":int(g("lengthOfLead")),"head":g("leadHead")}
print(json.dumps(out,indent=0)); print(want-set(out),file=sys.stderr)
