import React, { useState, useRef, useEffect } from 'react';
import mammoth from 'mammoth/mammoth.browser';

/* ================================================================ */
const SAMPLE_TRANSCRIPT = `[00:00:01] SPEAKER_JKRI:
There's nothing you can do with Bonsai that you could not do with Python or Matlab. Why? Well, because that's the same for any language. And they're all equivalent. The universal Turing machine theorem shows that that must be true.

[00:00:21] SPEAKER_KE9O:
Ummm. But in theory, after you abstract away enough, correct?

SPEAKER_JKRI:
No, in practice.

SPEAKER_KE9O:
Or you mean like...

SPEAKER_JKRI:
Or yea.

[00:00:35] SPEAKER_KE9O:
Because there's... I mean, the visual programming paradigm does give you something different in terms of how you think about the problem, right?

[00:00:45] SPEAKER_JKRI:
Absolutely. So, so the question is not about what you can do. It's about how you think about it. And Bonsai really forces you to think about reactive data streams. And that's a very powerful way to think about real-time experiments.

[00:01:05] SPEAKER_KE9O:
And that's what drew me to it initially. The idea that you can see your data flowing through the system in real time. You can debug visually. That's something you just don't get with a script.

[00:01:22] SPEAKER_JKRI:
Right. And the other thing is reproducibility. When you have a visual workflow, someone else can open it and immediately understand what's happening. With a Python script, you need to read through hundreds of lines of code.

[00:01:40] SPEAKER_KE9O:
That's a really good point about reproducibility. In our lab, we've had situations where someone leaves and their code becomes essentially unusable because nobody else can understand it.

[00:01:58] SPEAKER_JKRI:
Exactly. And that's a systemic problem in science. We talk about reproducibility of results, but we don't talk enough about reproducibility of methods. The tools matter.`;

const INITIAL_CODES = [
  { id: 'ec1', label: 'Epistemic Claims', parent: null, children: ['ec2', 'ec3'] },
  { id: 'ec2', label: 'Universal Equivalence', parent: 'ec1', children: [] },
  { id: 'ec3', label: 'Theoretical vs Practical', parent: 'ec1', children: [] },
  { id: 'ta1', label: 'Tool Affordances', parent: null, children: ['ta2', 'ta3', 'ta4'] },
  { id: 'ta2', label: 'Visual Programming', parent: 'ta1', children: [] },
  { id: 'ta3', label: 'Real-time Feedback', parent: 'ta1', children: [] },
  { id: 'ta4', label: 'Debugging', parent: 'ta1', children: [] },
  { id: 'rep1', label: 'Reproducibility', parent: null, children: ['rep2', 'rep3'] },
  { id: 'rep2', label: 'Method Transparency', parent: 'rep1', children: [] },
  { id: 'rep3', label: 'Knowledge Transfer', parent: 'rep1', children: [] },
];

const parseParagraphs = (text) => {
  const paragraphs = [];
  const lines = text.split('\n');
  let current = null;
  const speakerLineRe = /^(?:\[(\d{1,2}:\d{2}:\d{2})\]\s*|\((\d{1,2}:\d{2}:\d{2})\)\s*)?([A-Za-z_][A-Za-z0-9_.\-/ ]*):(\s*(.*))?$/;
  for (const rawLine of lines) {
    const line = rawLine.replace(/\r/, '').trim();
    if (!line) continue;
    const m = line.match(speakerLineRe);
    if (m) {
      if (current && current.text.trim()) paragraphs.push({ ...current, text: current.text.trim() });
      current = { id: `p${paragraphs.length}`, timestamp: m[1] || m[2] || '', speaker: m[3].trim(), text: (m[5] || '').trim() };
    } else {
      if (current) { current.text += (current.text ? ' ' : '') + line; }
      else { current = { id: `p${paragraphs.length}`, timestamp: '', speaker: 'Preamble', text: line }; }
    }
  }
  if (current && current.text.trim()) paragraphs.push({ ...current, text: current.text.trim() });
  return paragraphs;
};

const getSentences = (text) => {
  const sentences = [];
  const re = /[^.!?]*[.!?]+[\s]?|[^.!?]+$/g;
  let match;
  while ((match = re.exec(text)) !== null) {
    if (match[0].trim()) sentences.push({ start: match.index, end: match.index + match[0].length, text: match[0] });
  }
  if (sentences.length === 0 && text.trim()) sentences.push({ start: 0, end: text.length, text });
  return sentences;
};

const CODER_STYLES = {
  'Ana': { bg: 'rgba(99, 102, 241, 0.18)', border: '#6366f1', label: '#4338ca', chip: '#eef2ff' },
  'Nedah': { bg: 'rgba(14, 165, 233, 0.18)', border: '#0ea5e9', label: '#0369a1', chip: '#f0f9ff' },
};

/* ================================================================ */
export default function QualCoder() {
  const [mode, setMode] = useState('Coding');
  const [currentCoder, setCurrentCoder] = useState('Ana');
  const coders = ['Ana', 'Nedah'];
  const [visibleCoders, setVisibleCoders] = useState({ 'Ana': true, 'Nedah': true });
  const [codes, setCodes] = useState(INITIAL_CODES);
  const [paragraphs, setParagraphs] = useState(parseParagraphs(SAMPLE_TRANSCRIPT));
  const [expandedCodes, setExpandedCodes] = useState({ ec1: true, ta1: true, rep1: true });
  const [editingParagraphId, setEditingParagraphId] = useState(null);
  const [editText, setEditText] = useState('');
  const [expandedComparison, setExpandedComparison] = useState(null);
  const [editingCompHL, setEditingCompHL] = useState(null);
  const [editCompData, setEditCompData] = useState({ codeId: '', interpretation: '', hashtags: '' });
  const [searchMode, setSearchMode] = useState('code');
  const [searchTerm, setSearchTerm] = useState('');
  const [searchCodeId, setSearchCodeId] = useState(null);

  const [selection, setSelection] = useState(null);
  const [showCodeModal, setShowCodeModal] = useState(false);
  const [newCodeLabel, setNewCodeLabel] = useState('');
  const [modalCodeId, setModalCodeId] = useState('');
  const [modalInterpretation, setModalInterpretation] = useState('');
  const [modalHashtags, setModalHashtags] = useState('');
  const [modalParent, setModalParent] = useState('');

  const [showAddCode, setShowAddCode] = useState(false);
  const [addCodeLabel, setAddCodeLabel] = useState('');
  const [addCodeParent, setAddCodeParent] = useState('');
  const [editingCodeId, setEditingCodeId] = useState(null);
  const [editCodeLabel, setEditCodeLabel] = useState('');

  const [highlights, setHighlights] = useState({
    h1: { paragraphId: 'p0', start: 0, end: 95, codeId: 'ec2', coder: 'Ana', interpretation: 'Speaker emphasizes theoretical equivalence', hashtags: ['theory'], timestamp: '2024-01-15T10:30:00Z' },
    h2: { paragraphId: 'p0', start: 60, end: 160, codeId: 'ec1', coder: 'Nedah', interpretation: 'Turing completeness argument', hashtags: ['turing'], timestamp: '2024-01-15T11:00:00Z' },
    h3: { paragraphId: 'p5', start: 0, end: 80, codeId: 'ta2', coder: 'Ana', interpretation: 'Visual paradigm changes cognitive approach', hashtags: ['visual'], timestamp: '2024-01-15T10:45:00Z' },
  });

  /* MEMOS */
  const [memos, setMemos] = useState({ paragraphs: {}, selections: [] });
  const [showMemoModal, setShowMemoModal] = useState(false);
  const [memoModalType, setMemoModalType] = useState('paragraph');
  const [memoModalTarget, setMemoModalTarget] = useState('');
  const [memoModalSelection, setMemoModalSelection] = useState(null);
  const [memoModalTitle, setMemoModalTitle] = useState('');
  const [memoModalText, setMemoModalText] = useState('');
  const [editingMemoId, setEditingMemoId] = useState(null);

  const [hoveredSentence, setHoveredSentence] = useState(null);
  const [focusedSentence, setFocusedSentence] = useState(null);
  const [focusedParagraphId, setFocusedParagraphId] = useState(null);

  /* Editing highlight in focused codes panel */
  const [editingFocusedHL, setEditingFocusedHL] = useState(null);
  const [editFocusedData, setEditFocusedData] = useState({ codeId: '', newCodeLabel: '', interpretation: '', hashtags: '' });

  const [audioUrl, setAudioUrl] = useState(null);
  const [playbackRate, setPlaybackRate] = useState(1);
  const audioRef = useRef(null);

  const [rightPanelWidth, setRightPanelWidth] = useState(320);
  const isDraggingRef = useRef(false);
  const containerRef = useRef(null);

  /* ---------- effects ---------- */
  useEffect(() => { if (audioRef.current) audioRef.current.playbackRate = playbackRate; }, [playbackRate]);

  useEffect(() => {
    const onMove = (e) => {
      if (!isDraggingRef.current || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      setRightPanelWidth(Math.max(220, Math.min(rect.right - e.clientX, rect.width - 300)));
    };
    const onUp = () => { if (isDraggingRef.current) { isDraggingRef.current = false; document.body.style.cursor = ''; document.body.style.userSelect = ''; } };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); };
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.code === 'Space' && selection && !showCodeModal && !showMemoModal) {
        const tag = document.activeElement?.tagName?.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        e.preventDefault();
        setShowCodeModal(true);
        setNewCodeLabel(''); setModalCodeId(''); setModalInterpretation(''); setModalHashtags(''); setModalParent('');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selection, showCodeModal, showMemoModal]);

  /* ---------- highlight rendering ---------- */
  const renderHighlightedSlice = (fullText, paragraphId, sliceStart, sliceEnd) => {
    const relevant = Object.entries(highlights)
      .filter(([_, h]) => h.paragraphId === paragraphId && visibleCoders[h.coder])
      .map(([id, h]) => ({ ...h, id }));
    const sliceText = fullText.slice(sliceStart, sliceEnd);
    if (relevant.length === 0) return sliceText;
    const len = sliceText.length;
    const charCoders = new Array(len).fill(null).map(() => new Set());
    for (const h of relevant) {
      const s = Math.max(0, h.start - sliceStart);
      const e = Math.min(len, h.end - sliceStart);
      if (s >= e) continue;
      for (let i = s; i < e; i++) charCoders[i].add(h.coder);
    }
    const segments = [];
    let segStart = 0;
    for (let i = 1; i <= len; i++) {
      const prev = charCoders[i - 1];
      const curr = i < len ? charCoders[i] : null;
      const same = curr && prev.size === curr.size && [...prev].every(c => curr.has(c));
      if (!same) { segments.push({ start: segStart, end: i, coders: [...charCoders[segStart]] }); segStart = i; }
    }
    return segments.map((seg, idx) => {
      const chunk = sliceText.slice(seg.start, seg.end);
      if (seg.coders.length === 0) return <span key={idx}>{chunk}</span>;
      const overlap = seg.coders.length >= 2;
      const bg = overlap ? 'rgba(99, 60, 180, 0.35)' : (CODER_STYLES[seg.coders[0]]?.bg || 'rgba(200,200,200,0.3)');
      const border = overlap ? '#5b21b6' : (CODER_STYLES[seg.coders[0]]?.border || '#888');
      return <span key={idx} style={{ backgroundColor: bg, borderBottom: `2px solid ${border}`, borderRadius: 2, padding: '1px 0', cursor: 'help' }}>{chunk}</span>;
    });
  };

  const renderParagraphContent = (para) => {
    const sentences = getSentences(para.text);
    return sentences.map((sent, sIdx) => {
      const isHovered = hoveredSentence?.paraId === para.id && hoveredSentence?.idx === sIdx;
      const isFocused = focusedSentence?.paraId === para.id && focusedSentence?.idx === sIdx;
      return (
        <span key={sIdx}
          onMouseEnter={() => setHoveredSentence({ paraId: para.id, idx: sIdx, start: sent.start, end: sent.end })}
          onMouseLeave={() => setHoveredSentence(null)}
          onClick={(e) => { const sel = window.getSelection(); if (sel && sel.toString().trim()) return; e.stopPropagation(); setFocusedSentence({ paraId: para.id, idx: sIdx, start: sent.start, end: sent.end }); setFocusedParagraphId(null); }}
          style={{
            display: 'inline',
            background: isFocused ? 'rgba(99,102,241,0.07)' : isHovered ? 'rgba(0,0,0,0.03)' : 'transparent',
            borderRadius: 3,
            transition: 'all 0.15s ease',
            position: 'relative',
            top: isHovered && !isFocused ? -1 : 0,
            boxShadow: isHovered && !isFocused ? '0 2px 8px rgba(0,0,0,0.08)' : 'none',
            padding: isHovered ? '2px 1px' : '0px 1px',
            cursor: 'pointer',
          }}>
          {renderHighlightedSlice(para.text, para.id, sent.start, sent.end)}
        </span>
      );
    });
  };

  const handleTextSelection = (paragraphId) => (e) => {
    const sel = window.getSelection();
    const text = sel?.toString()?.trim();
    if (!text) return;
    const range = sel.getRangeAt(0);
    const pre = range.cloneRange();
    pre.selectNodeContents(e.currentTarget);
    pre.setEnd(range.startContainer, range.startOffset);
    const start = pre.toString().length;
    const end = start + sel.toString().length;
    setSelection({ text, start, end, paragraphId });
  };

  const applyCode = () => {
    if (!selection) return;
    let codeId = modalCodeId;
    if (newCodeLabel.trim() && !modalCodeId) {
      const id = 'code_' + Date.now();
      const parentId = modalParent || null;
      const newCode = { id, label: newCodeLabel.trim(), parent: parentId, children: [] };
      const updated = [...codes, newCode];
      if (parentId) { const pi = updated.findIndex(c => c.id === parentId); if (pi >= 0) updated[pi] = { ...updated[pi], children: [...updated[pi].children, id] }; }
      setCodes(updated);
      codeId = id;
    }
    if (!codeId) return;
    const hId = 'h' + Date.now();
    const hashtags = modalHashtags.split(',').map(t => t.trim()).filter(Boolean);
    setHighlights(prev => ({ ...prev, [hId]: { paragraphId: selection.paragraphId, start: selection.start, end: selection.end, codeId, coder: currentCoder, interpretation: modalInterpretation, hashtags, timestamp: new Date().toISOString() } }));
    setShowCodeModal(false); setSelection(null); setNewCodeLabel(''); setModalCodeId(''); setModalInterpretation(''); setModalHashtags(''); setModalParent('');
  };

  /* ---------- code tree ---------- */
  const getCodeCount = (codeId) => Object.values(highlights).filter(h => h.codeId === codeId && visibleCoders[h.coder]).length;
  const addNewCode = () => {
    if (!addCodeLabel.trim()) return;
    const id = 'code_' + Date.now(); const parentId = addCodeParent || null;
    const newCode = { id, label: addCodeLabel.trim(), parent: parentId, children: [] };
    const updated = [...codes, newCode];
    if (parentId) { const pi = updated.findIndex(c => c.id === parentId); if (pi >= 0) updated[pi] = { ...updated[pi], children: [...updated[pi].children, id] }; }
    setCodes(updated); setAddCodeLabel(''); setAddCodeParent(''); setShowAddCode(false);
  };
  const deleteCode = (codeId) => {
    const toDelete = new Set();
    const collect = (id) => { toDelete.add(id); codes.filter(c => c.parent === id).forEach(child => collect(child.id)); };
    collect(codeId);
    setCodes(prev => prev.filter(c => !toDelete.has(c.id)).map(c => ({ ...c, children: c.children.filter(ch => !toDelete.has(ch)) })));
    setHighlights(prev => { const u = {}; Object.entries(prev).forEach(([k, v]) => { if (!toDelete.has(v.codeId)) u[k] = v; }); return u; });
  };
  const saveCodeRename = () => {
    if (!editingCodeId || !editCodeLabel.trim()) return;
    setCodes(prev => prev.map(c => c.id === editingCodeId ? { ...c, label: editCodeLabel.trim() } : c));
    setEditingCodeId(null); setEditCodeLabel('');
  };
  const deleteHighlight = (hId) => { setHighlights(prev => { const u = { ...prev }; delete u[hId]; return u; }); setEditingFocusedHL(null); };
  const saveCompEdit = (hKey) => {
    setHighlights(prev => ({ ...prev, [hKey]: { ...prev[hKey], codeId: editCompData.codeId || prev[hKey].codeId, interpretation: editCompData.interpretation, hashtags: editCompData.hashtags.split(',').map(t => t.trim()).filter(Boolean) } }));
    setEditingCompHL(null);
  };
  const saveFocusedEdit = (hKey) => {
    let codeId = editFocusedData.codeId;
    if (editFocusedData.newCodeLabel.trim() && !editFocusedData.codeId) {
      const id = 'code_' + Date.now();
      const newCode = { id, label: editFocusedData.newCodeLabel.trim(), parent: null, children: [] };
      setCodes(prev => [...prev, newCode]);
      codeId = id;
    }
    setHighlights(prev => ({ ...prev, [hKey]: { ...prev[hKey], codeId: codeId || prev[hKey].codeId, interpretation: editFocusedData.interpretation, hashtags: editFocusedData.hashtags.split(',').map(t => t.trim()).filter(Boolean) } }));
    setEditingFocusedHL(null);
  };

  const renderCodeTree = (parentId = null, depth = 0) => {
    const children = codes.filter(c => c.parent === parentId);
    if (children.length === 0) return null;
    return (
      <div style={{ marginLeft: depth > 0 ? 14 : 0 }}>
        {children.map(code => {
          const count = getCodeCount(code.id); const hasKids = code.children && code.children.length > 0;
          const isExpanded = expandedCodes[code.id]; const isEditing = editingCodeId === code.id;
          return (
            <div key={code.id}>
              <div onClick={() => hasKids && setExpandedCodes(prev => ({ ...prev, [code.id]: !prev[code.id] }))}
                style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '5px 6px', borderRadius: 4, cursor: hasKids ? 'pointer' : 'default', transition: 'background 0.1s' }}
                onMouseEnter={e => { e.currentTarget.style.background = '#f3f4f6'; }} onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}>
                <span style={{ color: '#9ca3af', width: 16, textAlign: 'center', fontSize: 11, userSelect: 'none', flexShrink: 0 }}>{hasKids ? (isExpanded ? '\u25BC' : '\u25B8') : '\u00B7'}</span>
                {isEditing ? (
                  <input autoFocus value={editCodeLabel} onChange={e => setEditCodeLabel(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') saveCodeRename(); if (e.key === 'Escape') setEditingCodeId(null); }}
                    onBlur={saveCodeRename} onClick={e => e.stopPropagation()}
                    style={{ flex: 1, padding: '1px 4px', border: '1px solid #6366f1', borderRadius: 3, fontSize: 13, outline: 'none' }} />
                ) : (
                  <span onDoubleClick={(e) => { e.stopPropagation(); setEditingCodeId(code.id); setEditCodeLabel(code.label); }}
                    style={{ flex: 1, fontSize: 13, color: '#1f2937' }}>{code.label}</span>
                )}
                {count > 0 && <span style={{ fontSize: 10, color: '#9ca3af', background: '#f3f4f6', borderRadius: 10, padding: '1px 6px', minWidth: 18, textAlign: 'center' }}>{count}</span>}
                <span onClick={(e) => { e.stopPropagation(); deleteCode(code.id); }} title="Delete code"
                  style={{ color: '#ef4444', cursor: 'pointer', fontSize: 12, opacity: 0.5, marginLeft: 2, flexShrink: 0 }}
                  onMouseEnter={e => { e.currentTarget.style.opacity = '1'; }} onMouseLeave={e => { e.currentTarget.style.opacity = '0.5'; }}>{'\u2715'}</span>
              </div>
              {hasKids && isExpanded && renderCodeTree(code.id, depth + 1)}
            </div>
          );
        })}
      </div>
    );
  };

  /* ---------- export ---------- */
  const handleExport = (format) => {
    if (format === 'json') {
      const data = { paragraphs, codes, highlights, memos, exportDate: new Date().toISOString() };
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'qualcoder-export.json'; a.click();
    } else {
      let csv = 'ParagraphID,Timestamp,Speaker,Excerpt,CodeLabel,Interpretation,Hashtags,Coder,DateApplied\n';
      Object.entries(highlights).forEach(([_, h]) => {
        const para = paragraphs.find(p => p.id === h.paragraphId); const code = codes.find(c => c.id === h.codeId);
        const excerpt = (para?.text || '').slice(h.start, h.end).replace(/"/g, '""');
        csv += `"${para?.id}","${para?.timestamp}","${para?.speaker}","${excerpt}","${code?.label}","${(h.interpretation || '').replace(/"/g, '""')}","${h.hashtags.join(',')}","${h.coder}","${h.timestamp}"\n`;
      });
      const blob = new Blob([csv], { type: 'text/csv' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'qualcoder-export.csv'; a.click();
    }
  };

  const handleAudioUpload = (e) => { const file = e.target.files?.[0]; if (!file) return; if (audioUrl) URL.revokeObjectURL(audioUrl); setAudioUrl(URL.createObjectURL(file)); setPlaybackRate(1); };

  const handleTranscriptUpload = async (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    const ext = file.name.split('.').pop().toLowerCase(); let text = '';
    if (ext === 'txt') { text = await file.text(); }
    else if (ext === 'docx') {
      try { const ab = await file.arrayBuffer(); const r = await mammoth.extractRawText({ arrayBuffer: ab }); text = r.value; }
      catch (err) { alert('Could not read the Word file.'); return; }
    } else { alert('Please upload a .txt or .docx file.'); return; }
    const parsed = parseParagraphs(text);
    if (parsed.length > 0) { setParagraphs(parsed); }
    else { const chunks = text.split(/\n\s*\n/).filter(c => c.trim()); setParagraphs(chunks.map((c, i) => ({ id: `p${i}`, timestamp: '', speaker: `Paragraph ${i + 1}`, text: c.trim() }))); }
    setHighlights({}); setMemos({ paragraphs: {}, selections: [] }); setSelection(null); setFocusedSentence(null); setFocusedParagraphId(null);
  };

  const startFresh = () => {
    if (!window.confirm('Clear all codes, highlights, and memos?')) return;
    setHighlights({}); setMemos({ paragraphs: {}, selections: [] }); setCodes([]); setSelection(null);
    setFocusedSentence(null); setFocusedParagraphId(null); setExpandedCodes({});
  };

  /* ---------- memo helpers ---------- */
  const openMemoModal = (type, target, selData = null, existingMemo = null) => {
    setMemoModalType(type);
    setMemoModalTarget(target);
    setMemoModalSelection(selData);
    setMemoModalTitle(existingMemo?.title || '');
    setMemoModalText(existingMemo?.text || '');
    setEditingMemoId(existingMemo?.id || null);
    setShowMemoModal(true);
  };

  const handleMemoClick = (paraId) => {
    if (selection && selection.paragraphId === paraId) {
      openMemoModal('selection', null, { paragraphId: selection.paragraphId, start: selection.start, end: selection.end, text: selection.text });
    } else {
      openMemoModal('paragraph', paraId);
    }
  };

  const saveMemo = () => {
    if (!memoModalTitle.trim() && !memoModalText.trim()) return;
    if (memoModalType === 'paragraph') {
      const paraId = memoModalTarget;
      if (editingMemoId) {
        setMemos(prev => ({ ...prev, paragraphs: { ...prev.paragraphs, [paraId]: (prev.paragraphs[paraId] || []).map(m => m.id === editingMemoId ? { ...m, title: memoModalTitle, text: memoModalText, timestamp: new Date().toISOString() } : m) } }));
      } else {
        const nm = { id: 'pm_' + Date.now(), title: memoModalTitle, text: memoModalText, author: currentCoder, timestamp: new Date().toISOString() };
        setMemos(prev => ({ ...prev, paragraphs: { ...prev.paragraphs, [paraId]: [...(prev.paragraphs[paraId] || []), nm] } }));
      }
    } else {
      if (editingMemoId) {
        setMemos(prev => ({ ...prev, selections: prev.selections.map(m => m.id === editingMemoId ? { ...m, title: memoModalTitle, text: memoModalText, timestamp: new Date().toISOString() } : m) }));
      } else {
        const nm = { id: 'sm_' + Date.now(), paragraphId: memoModalSelection.paragraphId, start: memoModalSelection.start, end: memoModalSelection.end, selectedText: memoModalSelection.text, title: memoModalTitle, text: memoModalText, author: currentCoder, timestamp: new Date().toISOString() };
        setMemos(prev => ({ ...prev, selections: [...prev.selections, nm] }));
      }
    }
    setShowMemoModal(false); setSelection(null);
  };

  const deleteMemo = (type, id, paraId = null) => {
    if (type === 'paragraph') {
      setMemos(prev => ({ ...prev, paragraphs: { ...prev.paragraphs, [paraId]: (prev.paragraphs[paraId] || []).filter(m => m.id !== id) } }));
    } else {
      setMemos(prev => ({ ...prev, selections: prev.selections.filter(m => m.id !== id) }));
    }
  };

  const getMemoIcons = (paraId) => {
    const pMemos = memos.paragraphs[paraId] || [];
    const sMemos = memos.selections.filter(m => m.paragraphId === paraId);
    const icons = [];
    pMemos.forEach(mm => {
      const cs = CODER_STYLES[mm.author] || { border: '#888', bg: 'rgba(200,200,200,0.2)' };
      icons.push(
        <span key={mm.id} title={`Paragraph memo by ${mm.author}: ${mm.title || 'Untitled'}`}
          onClick={(e) => { e.stopPropagation(); openMemoModal('paragraph', paraId, null, mm); }}
          style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 24, height: 24, borderRadius: 6, border: `2px solid ${cs.border}`, background: cs.bg, fontSize: 13, color: cs.border, cursor: 'pointer', fontWeight: 700, lineHeight: 1, transition: 'transform 0.1s' }}
          onMouseEnter={e => { e.currentTarget.style.transform = 'scale(1.15)'; }}
          onMouseLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }}
        >{'\u00B6'}</span>
      );
    });
    sMemos.forEach(mm => {
      const cs = CODER_STYLES[mm.author] || { border: '#888', bg: 'rgba(200,200,200,0.2)' };
      icons.push(
        <span key={mm.id} title={`Selection memo by ${mm.author}: ${mm.title || 'Untitled'}`}
          onClick={(e) => { e.stopPropagation(); openMemoModal('selection', null, { paragraphId: mm.paragraphId, start: mm.start, end: mm.end, text: mm.selectedText }, mm); }}
          style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 24, height: 24, borderRadius: 6, border: `2px solid ${cs.border}`, background: cs.bg, fontSize: 14, color: cs.border, cursor: 'pointer', fontWeight: 800, fontStyle: 'italic', fontFamily: 'Georgia, serif', lineHeight: 1, transition: 'transform 0.1s' }}
          onMouseEnter={e => { e.currentTarget.style.transform = 'scale(1.15)'; }}
          onMouseLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }}
        >T</span>
      );
    });
    return icons;
  };

  /* ---------- search ---------- */
  const searchResults = mode === 'Search'
    ? searchMode === 'code'
      ? (searchCodeId ? Object.entries(highlights).filter(([_, h]) => h.codeId === searchCodeId && visibleCoders[h.coder]).map(([id, h]) => ({ ...h, id, paragraph: paragraphs.find(p => p.id === h.paragraphId), code: codes.find(c => c.id === h.codeId) })) : [])
      : (searchTerm.length >= 2 ? paragraphs.flatMap(para => { const results = []; const re = new RegExp(searchTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'); let m; while ((m = re.exec(para.text)) !== null) { results.push({ paragraph: para, match: m[0], index: m.index }); } return results; }) : [])
    : [];

  /* ---------- focused codes panel with editing ---------- */
  const renderFocusedCodesPanel = () => {
    let title = ''; let relevantHL = [];
    let closeFn = () => { setFocusedParagraphId(null); setFocusedSentence(null); setEditingFocusedHL(null); };
    if (focusedParagraphId) {
      const para = paragraphs.find(p => p.id === focusedParagraphId);
      title = `Codes for ${para?.speaker || 'Unknown'}`;
      relevantHL = Object.entries(highlights).filter(([_, h]) => h.paragraphId === focusedParagraphId && visibleCoders[h.coder]);
    } else if (focusedSentence) {
      title = 'Sentence Codes';
      relevantHL = Object.entries(highlights).filter(([_, h]) => h.paragraphId === focusedSentence.paraId && h.start < focusedSentence.end && h.end > focusedSentence.start && visibleCoders[h.coder]);
    }
    if (!title) return null;
    return (
      <div style={{ borderBottom: '1px solid #e5e7eb' }}>
        <div style={{ padding: '10px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#f0f0ff' }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: '#4338ca' }}>{title}</span>
          <span onClick={closeFn} style={{ cursor: 'pointer', color: '#9ca3af', fontSize: 14 }}>{'\u2715'}</span>
        </div>
        <div style={{ padding: '8px 16px', maxHeight: 400, overflow: 'auto' }}>
          {relevantHL.length === 0 ? (
            <div style={{ fontSize: 12, color: '#9ca3af', fontStyle: 'italic', padding: '8px 0' }}>No codes applied yet</div>
          ) : relevantHL.map(([hId, h]) => {
            const code = codes.find(c => c.id === h.codeId);
            const para = paragraphs.find(p => p.id === h.paragraphId);
            const excerpt = para ? para.text.slice(h.start, h.end) : '';
            const st = CODER_STYLES[h.coder] || {};
            const isEditingThis = editingFocusedHL === hId;

            if (isEditingThis) {
              return (
                <div key={hId} style={{ padding: '10px 10px', background: '#fefefe', borderLeft: `3px solid ${st.border || '#888'}`, borderRadius: 4, marginBottom: 8, fontSize: 12, border: '1px solid #e5e7eb' }}>
                  <label style={{ fontSize: 11, fontWeight: 600, color: '#6b7280', display: 'block', marginBottom: 3 }}>Select existing code</label>
                  <select value={editFocusedData.codeId} onChange={e => setEditFocusedData(prev => ({ ...prev, codeId: e.target.value, newCodeLabel: '' }))}
                    style={{ width: '100%', padding: '4px 8px', border: '1px solid #d1d5db', borderRadius: 4, fontSize: 12, background: '#fff', marginBottom: 6, boxSizing: 'border-box' }}>
                    <option value="">{'\u2014'} or type new below {'\u2014'}</option>
                    {codes.map(c => <option key={c.id} value={c.id}>{c.parent ? '  \u2514 ' : ''}{c.label}</option>)}
                  </select>
                  <label style={{ fontSize: 11, fontWeight: 600, color: '#6b7280', display: 'block', marginBottom: 3 }}>Or type a new code name</label>
                  <input value={editFocusedData.newCodeLabel} onChange={e => setEditFocusedData(prev => ({ ...prev, newCodeLabel: e.target.value, codeId: e.target.value ? '' : prev.codeId }))}
                    placeholder="New code name..."
                    style={{ width: '100%', padding: '4px 8px', border: '1px solid #d1d5db', borderRadius: 4, fontSize: 12, background: '#fff', marginBottom: 8, boxSizing: 'border-box' }} />
                  <div style={{ color: '#6b7280', fontStyle: 'italic', marginBottom: 8, lineHeight: 1.5, fontSize: 11 }}>"{excerpt}"</div>
                  <label style={{ fontSize: 11, fontWeight: 600, color: '#6b7280', display: 'block', marginBottom: 3 }}>Interpretation</label>
                  <textarea value={editFocusedData.interpretation} onChange={e => setEditFocusedData(prev => ({ ...prev, interpretation: e.target.value }))}
                    style={{ width: '100%', padding: '4px 8px', border: '1px solid #d1d5db', borderRadius: 4, fontSize: 12, minHeight: 50, resize: 'vertical', boxSizing: 'border-box', marginBottom: 6 }} />
                  <label style={{ fontSize: 11, fontWeight: 600, color: '#6b7280', display: 'block', marginBottom: 3 }}>Hashtags</label>
                  <input value={editFocusedData.hashtags} onChange={e => setEditFocusedData(prev => ({ ...prev, hashtags: e.target.value }))} placeholder="comma-separated"
                    style={{ width: '100%', padding: '4px 8px', border: '1px solid #d1d5db', borderRadius: 4, fontSize: 12, boxSizing: 'border-box', marginBottom: 8 }} />
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button onClick={() => saveFocusedEdit(hId)} style={{ padding: '3px 12px', borderRadius: 4, fontSize: 11, fontWeight: 600, border: 'none', cursor: 'pointer', background: '#4f46e5', color: '#fff' }}>{'\u2713'} Save</button>
                    <button onClick={() => setEditingFocusedHL(null)} style={{ padding: '3px 12px', borderRadius: 4, fontSize: 11, border: '1px solid #d1d5db', cursor: 'pointer', background: '#fff', color: '#6b7280' }}>Cancel</button>
                    <button onClick={() => deleteHighlight(hId)} style={{ padding: '3px 12px', borderRadius: 4, fontSize: 11, border: '1px solid #fca5a5', cursor: 'pointer', background: '#fef2f2', color: '#dc2626', marginLeft: 'auto' }}>Delete</button>
                  </div>
                </div>
              );
            }

            return (
              <div key={hId} style={{ padding: '8px 10px', background: '#fff', borderLeft: `3px solid ${st.border || '#888'}`, borderRadius: 4, marginBottom: 8, fontSize: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontWeight: 700, color: '#111827' }}>{code?.label || '?'}</span>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <span style={{ fontSize: 10, color: st.label || '#666' }}>{h.coder}</span>
                    <span onClick={() => { setEditingFocusedHL(hId); setEditFocusedData({ codeId: h.codeId, newCodeLabel: '', interpretation: h.interpretation || '', hashtags: (h.hashtags || []).join(', ') }); }}
                      style={{ fontSize: 11, color: '#6366f1', cursor: 'pointer' }}>edit</span>
                    <span onClick={() => deleteHighlight(hId)} title="Delete" style={{ color: '#ef4444', cursor: 'pointer', fontSize: 11, opacity: 0.6 }}
                      onMouseEnter={e => { e.currentTarget.style.opacity = '1'; }} onMouseLeave={e => { e.currentTarget.style.opacity = '0.6'; }}>{'\u2715'}</span>
                  </div>
                </div>
                <div style={{ color: '#6b7280', marginTop: 3, fontStyle: 'italic' }}>"{excerpt}"</div>
                {h.interpretation && <div style={{ color: '#4b5563', marginTop: 4 }}>{h.interpretation}</div>}
                {h.hashtags && h.hashtags.length > 0 && (
                  <div style={{ display: 'flex', gap: 3, marginTop: 4, flexWrap: 'wrap' }}>
                    {h.hashtags.map(t => <span key={t} style={{ fontSize: 10, padding: '1px 6px', borderRadius: 10, background: st.chip || '#f3f4f6', color: st.label || '#666' }}>#{t}</span>)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  /* ================================================================ RENDER ================================================================ */
  return (
    <div style={{ fontFamily: 'system-ui, -apple-system, sans-serif', background: '#f8f9fa', height: '100vh', display: 'flex', flexDirection: 'column' }}>

      {/* TOP BAR */}
      <div style={{ background: '#fff', borderBottom: '1px solid #e5e7eb', padding: '10px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
        <span style={{ fontSize: 20, fontWeight: 800, color: '#1e1b4b', letterSpacing: '-0.5px' }}>QualCoder</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {['Coding', 'Comparison', 'Memos', 'Search'].map(m => (
            <button key={m} onClick={() => setMode(m)} style={{ padding: '6px 14px', borderRadius: 6, fontSize: 13, fontWeight: 600, border: 'none', cursor: 'pointer', background: mode === m ? '#4f46e5' : '#f3f4f6', color: mode === m ? '#fff' : '#374151' }}>{m}</button>
          ))}
          <button onClick={() => handleExport('json')} style={{ padding: '6px 14px', borderRadius: 6, fontSize: 13, fontWeight: 600, border: '1px solid #d1d5db', cursor: 'pointer', background: '#fff', color: '#374151', marginLeft: 8 }}>Export JSON</button>
          <button onClick={() => handleExport('csv')} style={{ padding: '6px 14px', borderRadius: 6, fontSize: 13, fontWeight: 600, border: '1px solid #d1d5db', cursor: 'pointer', background: '#fff', color: '#374151' }}>Export CSV</button>
        </div>
      </div>

      {/* CODING BAR */}
      {mode === 'Coding' && (
        <div style={{ background: '#fff', borderBottom: '1px solid #e5e7eb', padding: '8px 20px', flexShrink: 0, display: 'flex', alignItems: 'center', gap: 12, minHeight: 44 }}>
          <span style={{ fontSize: 12, color: '#6b7280', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Coding as</span>
          <select value={currentCoder} onChange={e => setCurrentCoder(e.target.value)} style={{ padding: '4px 8px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, background: '#fff', fontWeight: 600 }}>
            {coders.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <div style={{ width: 1, height: 24, background: '#e5e7eb' }} />
          {coders.map(c => (
            <label key={c} style={{ display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer', fontSize: 13, color: '#374151' }}>
              <input type="checkbox" checked={visibleCoders[c]} onChange={e => setVisibleCoders(prev => ({ ...prev, [c]: e.target.checked }))} />
              <span style={{ width: 10, height: 10, borderRadius: '50%', background: CODER_STYLES[c].border, display: 'inline-block' }} />{c}
            </label>
          ))}
          <div style={{ width: 1, height: 24, background: '#e5e7eb' }} />
          {selection ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1 }}>
              <span style={{ fontSize: 12, color: '#6b7280', maxWidth: 250, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                "{selection.text.slice(0, 50)}{selection.text.length > 50 ? '...' : ''}"
              </span>
              <button onClick={() => { setShowCodeModal(true); setNewCodeLabel(''); setModalCodeId(''); setModalInterpretation(''); setModalHashtags(''); setModalParent(''); }}
                style={{ padding: '5px 14px', borderRadius: 6, fontSize: 12, fontWeight: 600, border: 'none', cursor: 'pointer', background: '#4f46e5', color: '#fff' }}>+ Code</button>
              <span style={{ fontSize: 11, color: '#9ca3af' }}>Space = code</span>
              <button onClick={() => setSelection(null)} style={{ padding: '5px 10px', borderRadius: 6, fontSize: 13, border: '1px solid #d1d5db', cursor: 'pointer', background: '#fff', color: '#6b7280' }}>{'\u2715'}</button>
            </div>
          ) : (
            <span style={{ fontSize: 12, color: '#9ca3af', fontStyle: 'italic' }}>Select text to code it</span>
          )}
        </div>
      )}

      {/* AUDIO BAR */}
      <div style={{ background: '#fafaff', borderBottom: '1px solid #e5e7eb', padding: '6px 20px', display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0 }}>
        <label style={{ padding: '4px 12px', borderRadius: 6, fontSize: 12, fontWeight: 600, border: '1px solid #d1d5db', cursor: 'pointer', background: '#fff', color: '#374151', display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
          {'\uD83C\uDFB5'} {audioUrl ? 'Change Audio' : 'Upload Audio'}
          <input type="file" accept="audio/*" onChange={handleAudioUpload} style={{ display: 'none' }} />
        </label>
        {audioUrl && (<>
          <audio ref={audioRef} src={audioUrl} controls style={{ height: 32, flex: 1, minWidth: 200 }} />
          <div style={{ display: 'flex', gap: 3, flexShrink: 0 }}>
            {[1, 1.25, 1.5, 2].map(r => (
              <button key={r} onClick={() => setPlaybackRate(r)} style={{ padding: '2px 8px', borderRadius: 4, fontSize: 11, fontWeight: 600, border: '1px solid #d1d5db', cursor: 'pointer', background: playbackRate === r ? '#4f46e5' : '#fff', color: playbackRate === r ? '#fff' : '#374151' }}>{r}x</button>
            ))}
          </div>
        </>)}
      </div>

      {/* TRANSCRIPT UPLOAD BAR */}
      <div style={{ background: '#f8f8fc', borderBottom: '1px solid #e5e7eb', padding: '6px 20px', display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0 }}>
        <label style={{ padding: '4px 12px', borderRadius: 6, fontSize: 12, fontWeight: 600, border: '1px solid #d1d5db', cursor: 'pointer', background: '#fff', color: '#374151', display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
          {'\uD83D\uDCC4'} Upload Transcript (.txt / .docx)
          <input type="file" accept=".txt,.docx" onChange={handleTranscriptUpload} style={{ display: 'none' }} />
        </label>
        <span style={{ fontSize: 11, color: '#9ca3af' }}>{paragraphs.length} paragraphs loaded</span>
        <button onClick={startFresh} style={{ marginLeft: 'auto', padding: '4px 12px', borderRadius: 6, fontSize: 11, fontWeight: 600, border: '1px solid #fca5a5', cursor: 'pointer', background: '#fef2f2', color: '#dc2626' }}>Clear All Data</button>
      </div>

      {/* MAIN CONTENT */}
      <div ref={containerRef} style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>

        {/* LEFT: TRANSCRIPT */}
        <div style={{ flex: 1, overflow: 'auto', background: '#fff', minWidth: 300 }}>

          {mode === 'Coding' && (
            <div>
              {paragraphs.map(para => {
                const memoIcons = getMemoIcons(para.id);
                return (
                  <div key={para.id} onMouseUp={handleTextSelection(para.id)}
                    onDoubleClick={() => { setEditingParagraphId(para.id); setEditText(para.text); }}
                    style={{ padding: '14px 28px', borderBottom: '1px solid #f3f4f6', cursor: 'text', transition: 'background 0.1s', background: 'transparent' }}
                    onMouseEnter={e => { e.currentTarget.style.background = '#fafafa'; }}
                    onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}>
                    {editingParagraphId === para.id ? (
                      <div>
                        <textarea value={editText} onChange={e => setEditText(e.target.value)} autoFocus
                          style={{ width: '100%', padding: 8, border: '2px solid #6366f1', borderRadius: 6, fontSize: 14, fontFamily: 'monospace', minHeight: 80, resize: 'vertical', boxSizing: 'border-box' }} />
                        <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                          <button onClick={() => { setParagraphs(prev => prev.map(p => p.id === para.id ? { ...p, text: editText } : p)); setEditingParagraphId(null); }}
                            style={{ padding: '4px 14px', borderRadius: 6, fontSize: 12, fontWeight: 600, border: 'none', cursor: 'pointer', background: '#4f46e5', color: '#fff' }}>{'\u2713'} Save</button>
                          <button onClick={() => setEditingParagraphId(null)}
                            style={{ padding: '4px 14px', borderRadius: 6, fontSize: 12, fontWeight: 600, border: '1px solid #d1d5db', cursor: 'pointer', background: '#fff', color: '#6b7280' }}>Cancel</button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div style={{ display: 'flex', alignItems: 'center', marginBottom: 6 }}>
                          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                            {para.timestamp && <span style={{ fontSize: 11, color: '#9ca3af', fontFamily: 'monospace' }}>{para.timestamp}</span>}
                            <span onClick={(e) => { e.stopPropagation(); setFocusedParagraphId(focusedParagraphId === para.id ? null : para.id); setFocusedSentence(null); setEditingFocusedHL(null); }}
                              style={{ fontSize: 13, fontWeight: 700, color: '#111827', cursor: 'pointer', borderBottom: '1px dashed #9ca3af', paddingBottom: 1 }}
                              title="Click to view all codes">{para.speaker}</span>
                          </div>
                          <div style={{ marginLeft: 'auto', display: 'flex', gap: 5, alignItems: 'center' }}>
                            {memoIcons}
                            <button onClick={(e) => { e.stopPropagation(); handleMemoClick(para.id); }}
                              style={{ padding: '2px 10px', borderRadius: 5, fontSize: 11, fontWeight: 600, border: '1px solid #d1d5db', cursor: 'pointer', background: '#fff', color: '#6b7280', transition: 'all 0.12s' }}
                              onMouseEnter={e => { e.currentTarget.style.background = '#f3f4f6'; e.currentTarget.style.borderColor = '#9ca3af'; }}
                              onMouseLeave={e => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.borderColor = '#d1d5db'; }}
                            >+ memo</button>
                          </div>
                        </div>
                        <p style={{ fontSize: 14, lineHeight: 1.75, color: '#1f2937', margin: 0 }}>{renderParagraphContent(para)}</p>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {mode === 'Comparison' && (
            <div>
              {paragraphs.map(para => {
                const isExpanded = expandedComparison === para.id;
                const hlEntries = Object.entries(highlights).filter(([_, h]) => h.paragraphId === para.id);
                const byCoder = {}; coders.forEach(c => { byCoder[c] = hlEntries.filter(([_, h]) => h.coder === c); });
                return (
                  <div key={para.id} style={{ borderBottom: '1px solid #e5e7eb' }}>
                    <div onClick={() => setExpandedComparison(isExpanded ? null : para.id)}
                      style={{ padding: '14px 28px', cursor: 'pointer', background: isExpanded ? '#f9fafb' : '#fff' }}
                      onMouseEnter={e => { if (!isExpanded) e.currentTarget.style.background = '#fafafa'; }}
                      onMouseLeave={e => { if (!isExpanded) e.currentTarget.style.background = isExpanded ? '#f9fafb' : '#fff'; }}>
                      <div style={{ display: 'flex', gap: 10, marginBottom: 4, alignItems: 'baseline' }}>
                        {para.timestamp && <span style={{ fontSize: 11, color: '#9ca3af', fontFamily: 'monospace' }}>{para.timestamp}</span>}
                        <span style={{ fontSize: 13, fontWeight: 700, color: '#111827' }}>{para.speaker}</span>
                        <span style={{ fontSize: 11, color: '#6b7280', marginLeft: 'auto' }}>
                          {coders.map(c => byCoder[c]?.length > 0 ? <span key={c} style={{ color: CODER_STYLES[c].border, marginRight: 8 }}>{'\u25CF'} {c} ({byCoder[c].length})</span> : null)}
                        </span>
                      </div>
                      <p style={{ fontSize: 14, color: '#374151', margin: 0 }}>{para.text}</p>
                    </div>
                    {isExpanded && (
                      <div style={{ padding: '12px 28px 20px', background: '#f9fafb', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
                        {coders.map(coder => (
                          <div key={coder}>
                            <div style={{ fontSize: 13, fontWeight: 700, color: CODER_STYLES[coder].label, marginBottom: 8 }}>{coder}'s Codes</div>
                            {byCoder[coder].length > 0 ? byCoder[coder].map(([hKey, h]) => {
                              const code = codes.find(c => c.id === h.codeId);
                              const isEditingThis = editingCompHL === hKey;
                              const excerpt = para.text.slice(h.start, h.end);
                              return (
                                <div key={hKey} style={{ padding: '10px 12px', background: '#fff', borderLeft: `3px solid ${CODER_STYLES[coder].border}`, borderRadius: 4, marginBottom: 8, fontSize: 12 }}>
                                  {isEditingThis ? (
                                    <div onClick={e => e.stopPropagation()}>
                                      <label style={{ fontSize: 11, fontWeight: 600, color: '#6b7280', display: 'block', marginBottom: 3 }}>Code</label>
                                      <select value={editCompData.codeId} onChange={e => setEditCompData(prev => ({ ...prev, codeId: e.target.value }))}
                                        style={{ width: '100%', padding: '4px 8px', border: '1px solid #d1d5db', borderRadius: 4, fontSize: 12, background: '#fff', marginBottom: 8, boxSizing: 'border-box' }}>
                                        {codes.map(c => <option key={c.id} value={c.id}>{c.parent ? '  \u2514 ' : ''}{c.label}</option>)}
                                      </select>
                                      <div style={{ color: '#6b7280', fontStyle: 'italic', marginBottom: 8, lineHeight: 1.5 }}>"{excerpt}"</div>
                                      <label style={{ fontSize: 11, fontWeight: 600, color: '#6b7280', display: 'block', marginBottom: 3 }}>Interpretation</label>
                                      <textarea value={editCompData.interpretation} onChange={e => setEditCompData(prev => ({ ...prev, interpretation: e.target.value }))}
                                        style={{ width: '100%', padding: '4px 8px', border: '1px solid #d1d5db', borderRadius: 4, fontSize: 12, minHeight: 50, resize: 'vertical', boxSizing: 'border-box', marginBottom: 6 }} />
                                      <label style={{ fontSize: 11, fontWeight: 600, color: '#6b7280', display: 'block', marginBottom: 3 }}>Hashtags</label>
                                      <input value={editCompData.hashtags} onChange={e => setEditCompData(prev => ({ ...prev, hashtags: e.target.value }))} placeholder="comma-separated"
                                        style={{ width: '100%', padding: '4px 8px', border: '1px solid #d1d5db', borderRadius: 4, fontSize: 12, boxSizing: 'border-box', marginBottom: 8 }} />
                                      <div style={{ display: 'flex', gap: 4 }}>
                                        <button onClick={() => saveCompEdit(hKey)} style={{ padding: '3px 12px', borderRadius: 4, fontSize: 11, fontWeight: 600, border: 'none', cursor: 'pointer', background: '#4f46e5', color: '#fff' }}>{'\u2713'} Save</button>
                                        <button onClick={() => setEditingCompHL(null)} style={{ padding: '3px 12px', borderRadius: 4, fontSize: 11, border: '1px solid #d1d5db', cursor: 'pointer', background: '#fff', color: '#6b7280' }}>Cancel</button>
                                        <button onClick={() => { deleteHighlight(hKey); setEditingCompHL(null); }} style={{ padding: '3px 12px', borderRadius: 4, fontSize: 11, border: '1px solid #fca5a5', cursor: 'pointer', background: '#fef2f2', color: '#dc2626', marginLeft: 'auto' }}>Delete</button>
                                      </div>
                                    </div>
                                  ) : (
                                    <div onClick={e => e.stopPropagation()} onDoubleClick={() => { setEditingCompHL(hKey); setEditCompData({ codeId: h.codeId, interpretation: h.interpretation || '', hashtags: (h.hashtags || []).join(', ') }); }}>
                                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                                        <span style={{ fontWeight: 700, color: '#111827' }}>{code?.label}</span>
                                        <span onClick={() => { setEditingCompHL(hKey); setEditCompData({ codeId: h.codeId, interpretation: h.interpretation || '', hashtags: (h.hashtags || []).join(', ') }); }}
                                          style={{ fontSize: 11, color: '#6366f1', cursor: 'pointer' }}>edit</span>
                                      </div>
                                      <div style={{ color: '#6b7280', fontStyle: 'italic', lineHeight: 1.5 }}>"{excerpt}"</div>
                                      {h.interpretation && <div style={{ color: '#4b5563', marginTop: 6, lineHeight: 1.5 }}>{h.interpretation}</div>}
                                      {h.hashtags && h.hashtags.length > 0 && (
                                        <div style={{ display: 'flex', gap: 3, marginTop: 6, flexWrap: 'wrap' }}>
                                          {h.hashtags.map(t => <span key={t} style={{ fontSize: 10, padding: '1px 6px', borderRadius: 10, background: CODER_STYLES[coder].chip, color: CODER_STYLES[coder].label }}>#{t}</span>)}
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            }) : <div style={{ fontSize: 12, color: '#9ca3af', fontStyle: 'italic' }}>No codes applied</div>}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* MEMOS TAB */}
          {mode === 'Memos' && (() => {
            const parasWithMemos = paragraphs.filter(p => (memos.paragraphs[p.id] || []).length > 0 || memos.selections.some(m => m.paragraphId === p.id));
            return (
              <div style={{ padding: 28 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
                  <h3 style={{ fontSize: 18, fontWeight: 700, color: '#111827', margin: 0 }}>All Memos</h3>
                  <select onChange={(e) => { if (e.target.value) openMemoModal('paragraph', e.target.value); e.target.value = ''; }}
                    style={{ padding: '5px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 12, background: '#fff', cursor: 'pointer' }}>
                    <option value="">+ Add paragraph memo...</option>
                    {paragraphs.map(p => <option key={p.id} value={p.id}>{p.speaker} — {p.text.slice(0, 40)}...</option>)}
                  </select>
                </div>
                {parasWithMemos.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: 60, color: '#9ca3af', fontSize: 14 }}>No memos yet. Use "+ memo" on paragraphs in Coding mode, or select text and click "+ memo".</div>
                ) : parasWithMemos.map(para => {
                  const pMemos = memos.paragraphs[para.id] || [];
                  const sMemos = memos.selections.filter(m => m.paragraphId === para.id);
                  return (
                    <div key={para.id} style={{ marginBottom: 24, border: '1px solid #e5e7eb', borderRadius: 10, overflow: 'hidden' }}>
                      <div style={{ padding: '12px 16px', background: '#f9fafb', borderBottom: '1px solid #e5e7eb' }}>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 4 }}>
                          {para.timestamp && <span style={{ fontSize: 11, color: '#9ca3af', fontFamily: 'monospace' }}>{para.timestamp}</span>}
                          <span style={{ fontSize: 13, fontWeight: 700, color: '#111827' }}>{para.speaker}</span>
                          <button onClick={() => openMemoModal('paragraph', para.id)}
                            style={{ marginLeft: 'auto', padding: '2px 8px', borderRadius: 4, fontSize: 11, border: '1px solid #d1d5db', cursor: 'pointer', background: '#fff', color: '#6b7280' }}>+ memo</button>
                        </div>
                        <p style={{ fontSize: 13, color: '#6b7280', margin: 0, lineHeight: 1.5 }}>{para.text}</p>
                      </div>
                      {pMemos.length > 0 && (
                        <div style={{ padding: '10px 16px', borderBottom: sMemos.length > 0 ? '1px solid #f3f4f6' : 'none' }}>
                          <div style={{ fontSize: 11, fontWeight: 600, color: '#f59e0b', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 6 }}>{'\u00B6'} Paragraph Memos</div>
                          {pMemos.map(mm => {
                            const mSt = CODER_STYLES[mm.author] || { border: '#888' };
                            return (
                              <div key={mm.id} style={{ padding: '10px 12px', background: '#fffbeb', borderLeft: `3px solid ${mSt.border}`, borderRadius: 6, marginBottom: 8 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                                  <span style={{ fontSize: 13, fontWeight: 700, color: '#92400e' }}>{mm.title || 'Untitled memo'}</span>
                                  <div style={{ display: 'flex', gap: 6 }}>
                                    <span onClick={() => openMemoModal('paragraph', para.id, null, mm)} style={{ fontSize: 11, color: '#6366f1', cursor: 'pointer' }}>edit</span>
                                    <span onClick={() => deleteMemo('paragraph', mm.id, para.id)} style={{ fontSize: 11, color: '#ef4444', cursor: 'pointer' }}>delete</span>
                                  </div>
                                </div>
                                {mm.text && <div style={{ fontSize: 13, color: '#374151', lineHeight: 1.6 }}>{mm.text}</div>}
                                <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 6 }}>{mm.author} {'\u00B7'} {new Date(mm.timestamp).toLocaleDateString()}</div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                      {sMemos.length > 0 && (
                        <div style={{ padding: '10px 16px' }}>
                          <div style={{ fontSize: 11, fontWeight: 600, color: '#6366f1', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 6 }}>T Selection Memos</div>
                          {sMemos.map(mm => {
                            const mSt = CODER_STYLES[mm.author] || { border: '#888' };
                            return (
                              <div key={mm.id} style={{ padding: '10px 12px', background: '#f0f0ff', borderLeft: `3px solid ${mSt.border}`, borderRadius: 6, marginBottom: 8 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                                  <span style={{ fontSize: 13, fontWeight: 700, color: '#4338ca' }}>{mm.title || 'Untitled memo'}</span>
                                  <div style={{ display: 'flex', gap: 6 }}>
                                    <span onClick={() => openMemoModal('selection', null, { paragraphId: mm.paragraphId, start: mm.start, end: mm.end, text: mm.selectedText }, mm)} style={{ fontSize: 11, color: '#6366f1', cursor: 'pointer' }}>edit</span>
                                    <span onClick={() => deleteMemo('selection', mm.id)} style={{ fontSize: 11, color: '#ef4444', cursor: 'pointer' }}>delete</span>
                                  </div>
                                </div>
                                <div style={{ fontSize: 12, color: '#6b7280', fontStyle: 'italic', marginBottom: 4 }}>"{mm.selectedText}"</div>
                                {mm.text && <div style={{ fontSize: 13, color: '#374151', lineHeight: 1.6 }}>{mm.text}</div>}
                                <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 6 }}>{mm.author} {'\u00B7'} {new Date(mm.timestamp).toLocaleDateString()}</div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })()}

          {/* SEARCH */}
          {mode === 'Search' && (
            <div style={{ padding: 28 }}>
              <div style={{ display: 'flex', gap: 16, marginBottom: 20, alignItems: 'center' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
                  <input type="radio" value="code" checked={searchMode === 'code'} onChange={e => setSearchMode(e.target.value)} /> By Code
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
                  <input type="radio" value="keyword" checked={searchMode === 'keyword'} onChange={e => setSearchMode(e.target.value)} /> By Keyword
                </label>
                <div style={{ flex: 1 }}>
                  {searchMode === 'code' ? (
                    <select value={searchCodeId || ''} onChange={e => setSearchCodeId(e.target.value || null)} style={{ width: '100%', padding: '6px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, background: '#fff' }}>
                      <option value="">Select a code...</option>
                      {codes.map(c => <option key={c.id} value={c.id}>{c.parent ? '  \u2514 ' : ''}{c.label}</option>)}
                    </select>
                  ) : (
                    <input type="text" placeholder="Enter keyword..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} style={{ width: '100%', padding: '6px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13 }} />
                  )}
                </div>
              </div>
              {searchResults.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {searchResults.map((r, i) => (
                    <div key={i} style={{ padding: 14, border: '1px solid #e5e7eb', borderRadius: 8, background: '#fff' }}>
                      <div style={{ fontSize: 11, color: '#6b7280', marginBottom: 4 }}>{r.paragraph?.speaker || ''} {'\u00B7'} {r.paragraph?.timestamp || ''}</div>
                      {r.code && <div style={{ fontSize: 13, fontWeight: 600, color: '#4f46e5', marginBottom: 4 }}>{r.code.label}</div>}
                      <div style={{ fontSize: 13, color: '#374151' }}>
                        {searchMode === 'keyword' ? (<>...{r.paragraph.text.slice(Math.max(0, r.index - 40), r.index)}<mark style={{ background: '#fef08a', padding: '1px 2px', borderRadius: 2 }}>{r.match}</mark>{r.paragraph.text.slice(r.index + r.match.length, r.index + r.match.length + 40)}...</>) : (<span>"{(r.paragraph?.text || '').slice(r.start, r.end)}"</span>)}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ textAlign: 'center', padding: 40, color: '#9ca3af', fontSize: 13 }}>{searchMode === 'code' && !searchCodeId ? 'Select a code to search' : searchMode === 'keyword' && searchTerm.length < 2 ? 'Type at least 2 characters...' : 'No results found'}</div>
              )}
            </div>
          )}
        </div>

        {/* DRAG HANDLE */}
        <div onMouseDown={() => { isDraggingRef.current = true; document.body.style.cursor = 'col-resize'; document.body.style.userSelect = 'none'; }}
          style={{ width: 5, cursor: 'col-resize', background: '#e5e7eb', flexShrink: 0 }}
          onMouseEnter={e => { e.currentTarget.style.background = '#6366f1'; }}
          onMouseLeave={e => { if (!isDraggingRef.current) e.currentTarget.style.background = '#e5e7eb'; }} />

        {/* RIGHT PANEL: Focused Codes (top) + Code Tree (bottom) */}
        <div style={{ width: rightPanelWidth, background: '#fff', overflow: 'auto', flexShrink: 0, display: 'flex', flexDirection: 'column' }}>
          {renderFocusedCodesPanel()}
          {!focusedParagraphId && !focusedSentence && (
            <div style={{ padding: '30px 16px', textAlign: 'center', color: '#9ca3af', fontSize: 12, borderBottom: '1px solid #e5e7eb' }}>Click a speaker label or sentence to see codes here.</div>
          )}
          <div style={{ padding: '12px 16px', borderBottom: '1px solid #e5e7eb', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: '#111827' }}>Code Tree</span>
            <button onClick={() => setShowAddCode(!showAddCode)}
              style={{ width: 24, height: 24, borderRadius: 6, border: '1px solid #d1d5db', background: '#fff', cursor: 'pointer', fontSize: 16, lineHeight: '20px', color: '#6b7280', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>+</button>
          </div>
          {showAddCode && (
            <div style={{ padding: '10px 16px', borderBottom: '1px solid #e5e7eb', background: '#f9fafb' }}>
              <input value={addCodeLabel} onChange={e => setAddCodeLabel(e.target.value)} placeholder="New code name..."
                style={{ width: '100%', padding: '5px 8px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 12, marginBottom: 6, boxSizing: 'border-box' }} />
              <select value={addCodeParent} onChange={e => setAddCodeParent(e.target.value)}
                style={{ width: '100%', padding: '5px 8px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 12, marginBottom: 6, background: '#fff', boxSizing: 'border-box' }}>
                <option value="">No parent (top level)</option>
                {codes.filter(c => c.parent === null).map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
              <div style={{ display: 'flex', gap: 4 }}>
                <button onClick={addNewCode} style={{ flex: 1, padding: '4px 10px', borderRadius: 6, fontSize: 12, fontWeight: 600, border: 'none', cursor: 'pointer', background: '#4f46e5', color: '#fff' }}>Add</button>
                <button onClick={() => setShowAddCode(false)} style={{ padding: '4px 10px', borderRadius: 6, fontSize: 12, border: '1px solid #d1d5db', cursor: 'pointer', background: '#fff', color: '#6b7280' }}>{'\u2715'}</button>
              </div>
            </div>
          )}
          <div style={{ padding: '8px 10px', flex: 1, overflow: 'auto' }}>
            {codes.length > 0 ? renderCodeTree() : <div style={{ fontSize: 12, color: '#9ca3af', fontStyle: 'italic', padding: 8 }}>No codes yet. Click + to add.</div>}
          </div>
        </div>
      </div>

      {/* CODE MODAL */}
      {showCodeModal && selection && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}
          onKeyDown={(e) => { if (e.key === 'Escape') { setShowCodeModal(false); return; } if (e.key === 'Enter' && !e.shiftKey) { const tag = document.activeElement?.tagName?.toLowerCase(); if (tag === 'textarea') return; e.preventDefault(); applyCode(); } }}>
          <div style={{ background: '#fff', borderRadius: 12, boxShadow: '0 20px 60px rgba(0,0,0,0.2)', width: 420, padding: 24 }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: '#111827', marginBottom: 4 }}>Apply Code</div>
            <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 16 }}>Coding as <strong>{currentCoder}</strong>: "{selection.text.slice(0, 50)}{selection.text.length > 50 ? '...' : ''}"</div>
            <label style={{ fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 4 }}>Select existing code</label>
            <select value={modalCodeId} onChange={e => { setModalCodeId(e.target.value); if (e.target.value) setNewCodeLabel(''); }}
              style={{ width: '100%', padding: '6px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, background: '#fff', marginBottom: 12, boxSizing: 'border-box' }}>
              <option value="">{'\u2014'} or type a new code below {'\u2014'}</option>
              {codes.map(c => <option key={c.id} value={c.id}>{c.parent ? '  \u2514 ' : ''}{c.label}</option>)}
            </select>
            <label style={{ fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 4 }}>Or create new code</label>
            <input value={newCodeLabel} onChange={e => { setNewCodeLabel(e.target.value); if (e.target.value) setModalCodeId(''); }} placeholder="Type a new code name..."
              style={{ width: '100%', padding: '6px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, marginBottom: 6, boxSizing: 'border-box' }} />
            {newCodeLabel && (
              <select value={modalParent} onChange={e => setModalParent(e.target.value)}
                style={{ width: '100%', padding: '5px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 12, background: '#fff', marginBottom: 12, boxSizing: 'border-box' }}>
                <option value="">No parent (top level)</option>
                {codes.filter(c => c.parent === null).map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
            )}
            <label style={{ fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 4, marginTop: newCodeLabel ? 0 : 6 }}>Interpretation</label>
            <textarea value={modalInterpretation} onChange={e => setModalInterpretation(e.target.value)} placeholder="Your interpretation..."
              style={{ width: '100%', padding: '6px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, height: 70, resize: 'vertical', boxSizing: 'border-box' }} />
            <label style={{ fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 4, marginTop: 8 }}>Hashtags</label>
            <input value={modalHashtags} onChange={e => setModalHashtags(e.target.value)} placeholder="Comma-separated"
              style={{ width: '100%', padding: '6px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, boxSizing: 'border-box' }} />
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 20, paddingTop: 16, borderTop: '1px solid #f3f4f6', alignItems: 'center' }}>
              <span style={{ fontSize: 11, color: '#9ca3af', marginRight: 'auto' }}>Enter to save {'\u00B7'} Esc to cancel</span>
              <button onClick={() => setShowCodeModal(false)} style={{ padding: '6px 16px', borderRadius: 6, fontSize: 13, fontWeight: 600, border: '1px solid #d1d5db', cursor: 'pointer', background: '#fff', color: '#374151' }}>Cancel</button>
              <button onClick={applyCode} disabled={!modalCodeId && !newCodeLabel.trim()}
                style={{ padding: '6px 20px', borderRadius: 6, fontSize: 13, fontWeight: 600, border: 'none', cursor: 'pointer', background: (!modalCodeId && !newCodeLabel.trim()) ? '#c7d2fe' : '#4f46e5', color: '#fff' }}>Apply Code</button>
            </div>
          </div>
        </div>
      )}

      {/* MEMO MODAL */}
      {showMemoModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}
          onKeyDown={(e) => { if (e.key === 'Escape') setShowMemoModal(false); }}>
          <div style={{ background: '#fff', borderRadius: 12, boxShadow: '0 20px 60px rgba(0,0,0,0.2)', width: 440, padding: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <span style={{ fontSize: 20, color: memoModalType === 'paragraph' ? '#f59e0b' : '#6366f1', fontWeight: 700, fontFamily: memoModalType === 'selection' ? 'Georgia, serif' : 'inherit', fontStyle: memoModalType === 'selection' ? 'italic' : 'normal' }}>
                {memoModalType === 'paragraph' ? '\u00B6' : 'T'}
              </span>
              <span style={{ fontSize: 16, fontWeight: 700, color: '#111827' }}>
                {editingMemoId ? 'Edit' : 'New'} {memoModalType === 'paragraph' ? 'Paragraph Memo' : 'Selection Memo'}
              </span>
            </div>
            <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 16 }}>
              {memoModalType === 'paragraph'
                ? `${paragraphs.find(p => p.id === memoModalTarget)?.speaker || ''}`
                : `"${memoModalSelection?.text?.slice(0, 80) || ''}${(memoModalSelection?.text?.length || 0) > 80 ? '...' : ''}"`
              }
            </div>
            <label style={{ fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 4 }}>Title</label>
            <input value={memoModalTitle} onChange={e => setMemoModalTitle(e.target.value)} placeholder="Memo title (optional)..."
              style={{ width: '100%', padding: '6px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, marginBottom: 12, boxSizing: 'border-box' }} />
            <label style={{ fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 4 }}>Notes</label>
            <textarea value={memoModalText} onChange={e => setMemoModalText(e.target.value)} placeholder="Write your memo (optional)..." autoFocus
              style={{ width: '100%', padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, minHeight: 120, resize: 'vertical', boxSizing: 'border-box' }} />
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 20, paddingTop: 16, borderTop: '1px solid #f3f4f6', alignItems: 'center' }}>
              {editingMemoId && (
                <button onClick={() => { deleteMemo(memoModalType, editingMemoId, memoModalTarget); setShowMemoModal(false); }}
                  style={{ padding: '6px 16px', borderRadius: 6, fontSize: 13, fontWeight: 600, border: '1px solid #fca5a5', cursor: 'pointer', background: '#fef2f2', color: '#dc2626', marginRight: 'auto' }}>Delete</button>
              )}
              <button onClick={() => setShowMemoModal(false)} style={{ padding: '6px 16px', borderRadius: 6, fontSize: 13, fontWeight: 600, border: '1px solid #d1d5db', cursor: 'pointer', background: '#fff', color: '#374151' }}>Cancel</button>
              <button onClick={saveMemo} disabled={!memoModalTitle.trim() && !memoModalText.trim()}
                style={{ padding: '6px 20px', borderRadius: 6, fontSize: 13, fontWeight: 600, border: 'none', cursor: 'pointer', background: (!memoModalTitle.trim() && !memoModalText.trim()) ? '#c7d2fe' : '#4f46e5', color: '#fff' }}>
                {editingMemoId ? 'Save Changes' : 'Save Memo'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
