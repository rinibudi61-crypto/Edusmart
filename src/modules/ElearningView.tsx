import React, { useState } from 'react';
import { BookOpen, FileText, PlayCircle, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { ElearningItem, SchoolClass, Submission, Subject, UserProfile } from '../types/edusmart.ts';
import { createDocument, deleteDocument, generateSafeId, updateDocument } from '../lib/firebase.ts';

interface ParsedQuestion {
  prompt: string;
  options: string[];
  correctIdx: number;
  explanation: string;
}

function parseQuestion(raw: string): ParsedQuestion {
  const parts = raw.split('|');
  return {
    prompt: parts[0] || '',
    options: [parts[1] || 'A', parts[2] || 'B', parts[3] || 'C', parts[4] || 'D'],
    correctIdx: Number(parts[5] || 0),
    explanation: parts[6] || '',
  };
}

export function ElearningView({
  items,
  submissions,
  classes,
  subjects,
  userProfile,
  canWrite,
  onRefresh,
  notify,
}: {
  items: ElearningItem[];
  submissions: Submission[];
  classes: SchoolClass[];
  subjects: Subject[];
  userProfile: UserProfile;
  canWrite: boolean;
  onRefresh: () => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const [tab, setTab] = useState<'catalog' | 'submissions'>('catalog');
  const [itemType, setItemType] = useState<ElearningItem['itemType']>('Materi');
  const [title, setTitle] = useState('');
  const [subjectName, setSubjectName] = useState('');
  const [className, setClassName] = useState('');
  const [description, setDescription] = useState('');
  const [resourceType, setResourceType] = useState<ElearningItem['resourceType']>('PDF');
  const [resourceUrl, setResourceUrl] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [qPrompt, setQPrompt] = useState('');
  const [qOpts, setQOpts] = useState(['', '', '', '']);
  const [qCorrect, setQCorrect] = useState(0);
  const [qExplain, setQExplain] = useState('');
  const [questionBank, setQuestionBank] = useState<string[]>([]);

  // Active CBT Quiz / Task Modal
  const [activeCbt, setActiveCbt] = useState<ElearningItem | null>(null);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [cbtResult, setCbtResult] = useState<{ score: number; parsed: ParsedQuestion[] } | null>(null);
  const [taskAnswer, setTaskAnswer] = useState('');
  const [taskFile, setTaskFile] = useState('');

  const addQuestionToBank = () => {
    if (!qPrompt.trim()) return;
    const encoded = `${qPrompt.trim()}|${qOpts[0] || 'Opsi A'}|${qOpts[1] || 'Opsi B'}|${qOpts[2] || 'Opsi C'}|${qOpts[3] || 'Opsi D'}|${qCorrect}|${qExplain.trim()}`;
    setQuestionBank([...questionBank, encoded]);
    setQPrompt('');
    setQOpts(['', '', '', '']);
    setQExplain('');
  };

  const handleCreateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const cls = className || classes[0]?.name || 'XII IPA 1';
    const sub = subjectName || subjects[0]?.name || 'Matematika';
    const clsObj = classes.find((c) => c.name === cls);
    try {
      await createDocument('elearning_items', generateSafeId('el'), {
        itemType,
        title: title.trim(),
        subjectName: sub,
        classId: clsObj?.id || '',
        className: cls,
        teacherName: userProfile.displayName,
        description,
        resourceType: itemType === 'Kuis' || itemType === 'Ujian' ? 'CBT' : resourceType,
        resourceUrl,
        dueDate,
        questions: questionBank,
      });
      setTitle('');
      setDescription('');
      setResourceUrl('');
      setQuestionBank([]);
      notify('success', `${itemType} pembelajaran berhasil dipublikasikan.`);
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal membuat konten e-learning.');
    }
  };

  const handleSubmitCbt = async () => {
    if (!activeCbt?.id) return;
    const parsed = (activeCbt.questions || []).map(parseQuestion);
    let score = 0;
    const answersArr: string[] = [];

    if (activeCbt.itemType === 'Tugas') {
      await createDocument('submissions', generateSafeId('subm'), {
        itemId: activeCbt.id,
        itemTitle: activeCbt.title,
        itemType: 'Tugas',
        studentId: userProfile.uid,
        studentName: userProfile.displayName,
        classId: activeCbt.classId,
        answerText: taskAnswer,
        fileName: taskFile,
        answers: [],
        score: 0,
        feedback: '',
        status: 'Dikumpulkan',
        parentUid: userProfile.uid,
        studentUid: userProfile.uid,
      });
      notify('success', 'Tugas berhasil dikumpulkan.');
      setActiveCbt(null);
      setTaskAnswer('');
      setTaskFile('');
      await onRefresh();
      return;
    }

    let correctCount = 0;
    parsed.forEach((q, idx) => {
      const chosen = selectedAnswers[idx] ?? -1;
      answersArr.push(String(chosen));
      if (chosen === q.correctIdx) correctCount++;
    });
    score = parsed.length > 0 ? Math.round((correctCount / parsed.length) * 100) : 100;

    await createDocument('submissions', generateSafeId('subm'), {
      itemId: activeCbt.id,
      itemTitle: activeCbt.title,
      itemType: activeCbt.itemType === 'Ujian' ? 'Ujian' : 'Kuis',
      studentId: userProfile.uid,
      studentName: userProfile.displayName,
      classId: activeCbt.classId,
      answerText: `Selesai dikerjakan (${correctCount}/${parsed.length} benar)`,
      fileName: '',
      answers: answersArr,
      score,
      feedback: 'Dinilai otomatis oleh sistem CBT Aplikasi Manajemen Sekolah.',
      status: 'Dinilai',
      parentUid: userProfile.uid,
      studentUid: userProfile.uid,
    });
    setCbtResult({ score, parsed });
    notify('success', `Nilai CBT otomatis Anda: ${score}/100`);
    await onRefresh();
  };

  return (
    <div className="space-y-5">
      <div className="inline-flex p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
        <button onClick={() => setTab('catalog')} className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${tab === 'catalog' ? 'bg-white dark:bg-slate-900 text-brand dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'}`}>
          Materi, Tugas & Ujian CBT ({items.length})
        </button>
        <button onClick={() => setTab('submissions')} className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${tab === 'submissions' ? 'bg-white dark:bg-slate-900 text-brand dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'}`}>
          Riwayat Pengerjaan & Penilaian ({submissions.length})
        </button>
      </div>

      {tab === 'catalog' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {canWrite && (
            <form onSubmit={handleCreateItem} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 h-fit">
              <h3 className="text-sm font-semibold">Publikasikan Konten Belajar / CBT</h3>
              <div className="grid grid-cols-2 gap-2">
                <select value={itemType} onChange={(e) => setItemType(e.target.value as ElearningItem['itemType'])} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                  <option value="Materi">Materi Pembelajaran</option>
                  <option value="Tugas">Tugas Siswa</option>
                  <option value="Kuis">Kuis Online</option>
                  <option value="Ujian">Ujian Online</option>
                </select>
                <select value={resourceType} onChange={(e) => setResourceType(e.target.value as ElearningItem['resourceType'])} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                  <option value="PDF">Dokumen PDF</option>
                  <option value="Video">Video Pembelajaran</option>
                  <option value="Dokumen">Dokumen / Modul</option>
                  <option value="CBT">Bank Soal CBT</option>
                </select>
              </div>
              <input required placeholder="Judul Materi / Tugas / Ujian" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
              <div className="grid grid-cols-2 gap-2">
                <select value={subjectName} onChange={(e) => setSubjectName(e.target.value)} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                  <option value="">-- Mapel --</option>
                  {subjects.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
                </select>
                <select value={className} onChange={(e) => setClassName(e.target.value)} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                  <option value="">-- Kelas --</option>
                  {classes.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
                </select>
              </div>
              <textarea required rows={2} placeholder="Deskripsi & instruksi belajar" value={description} onChange={(e) => setDescription(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
              {(itemType === 'Materi' || itemType === 'Tugas') && (
                <div className="grid grid-cols-2 gap-2">
                  <input placeholder="URL PDF/Video atau nama file" value={resourceUrl} onChange={(e) => setResourceUrl(e.target.value)} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                  <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                </div>
              )}
              {(itemType === 'Kuis' || itemType === 'Ujian') && (
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="text-xs font-semibold">Bank Soal Objektif ({questionBank.length} soal)</div>
                  <input placeholder="Pertanyaan soal..." value={qPrompt} onChange={(e) => setQPrompt(e.target.value)} className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
                  <div className="grid grid-cols-2 gap-1.5">
                    {qOpts.map((opt, idx) => (
                      <input key={idx} placeholder={`Opsi ${String.fromCharCode(65 + idx)}`} value={opt} onChange={(e) => { const n = [...qOpts]; n[idx] = e.target.value; setQOpts(n); }} className="px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <select value={qCorrect} onChange={(e) => setQCorrect(Number(e.target.value))} className="px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                      <option value={0}>Kunci: A</option>
                      <option value={1}>Kunci: B</option>
                      <option value={2}>Kunci: C</option>
                      <option value={3}>Kunci: D</option>
                    </select>
                    <input placeholder="Pembahasan singkat" value={qExplain} onChange={(e) => setQExplain(e.target.value)} className="px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
                  </div>
                  <button type="button" onClick={addQuestionToBank} className="w-full py-1.5 text-xs font-medium rounded border border-brand text-brand dark:text-brand-light">
                    + Tambah ke Bank Soal
                  </button>
                </div>
              )}
              <button type="submit" className="w-full py-2 bg-brand hover:bg-brand-hover text-white text-sm font-medium rounded-lg inline-flex items-center justify-center gap-1.5">
                <Plus className="w-4 h-4" /> Publikasikan
              </button>
            </form>
          )}

          <div className={`${canWrite ? 'lg:col-span-2' : 'lg:col-span-3'} grid grid-cols-1 md:grid-cols-2 gap-4 h-fit`}>
            {items.map((el) => (
              <div key={el.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                    <span>{el.itemType} · {el.subjectName} · {el.className}</span>
                    {canWrite && el.id && (
                      <button onClick={() => deleteDocument('elearning_items', el.id!).then(onRefresh)} className="text-slate-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                    )}
                  </div>
                  <h4 className="text-base font-semibold text-slate-900 dark:text-white">{el.title}</h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">{el.description}</p>
                  <div className="text-[11px] text-slate-500 mt-3">
                    Pengampu: {el.teacherName} {el.dueDate ? `· Batas waktu: ${el.dueDate}` : ''}
                  </div>
                </div>
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <span className="text-xs font-mono text-slate-500">
                    {el.questions?.length ? `${el.questions.length} Soal CBT` : el.resourceType}
                  </span>
                  {el.itemType === 'Materi' ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-brand dark:text-brand-light">
                      <BookOpen className="w-3.5 h-3.5" /> {el.resourceUrl ? 'Tersedia Online' : 'Modul Terlampir'}
                    </span>
                  ) : (
                    <button
                      onClick={() => {
                        setActiveCbt(el);
                        setSelectedAnswers({});
                        setCbtResult(null);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-brand hover:bg-brand-hover text-white cursor-pointer"
                    >
                      {el.itemType === 'Tugas' ? <FileText className="w-3.5 h-3.5" /> : <PlayCircle className="w-3.5 h-3.5" />}
                      {el.itemType === 'Tugas' ? 'Kumpulkan Tugas' : 'Kerjakan CBT'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'submissions' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs font-semibold">
                <th className="py-3 px-4">Siswa</th>
                <th className="py-3 px-4">Tugas / Ujian</th>
                <th className="py-3 px-4">Ringkasan Jawaban</th>
                <th className="py-3 px-4 text-right">Nilai</th>
                <th className="py-3 px-4 text-right">Penilaian Guru</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {submissions.map((sub) => (
                <tr key={sub.id}>
                  <td className="py-3 px-4 font-medium">{sub.studentName}</td>
                  <td className="py-3 px-4 text-xs">{sub.itemTitle} ({sub.itemType})</td>
                  <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">
                    {sub.answerText} {sub.fileName && `· File: ${sub.fileName}`}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">{sub.score}</td>
                  <td className="py-3 px-4 text-right">
                    {canWrite && sub.status === 'Dikumpulkan' && sub.id ? (
                      <button
                        onClick={async () => {
                          await updateDocument('submissions', sub.id!, { score: 88, status: 'Dinilai', feedback: 'Tugas lengkap dan baik.' });
                          notify('success', 'Tugas telah dinilai (88).');
                          await onRefresh();
                        }}
                        className="px-2.5 py-1 text-xs rounded bg-emerald-600 text-white"
                      >
                        Beri Nilai 88
                      </button>
                    ) : (
                      <span className="text-xs text-emerald-600 font-medium">{sub.status}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal Pengerjaan CBT / Pengumpulan Tugas */}
      {activeCbt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-2xl w-full p-6 my-8 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-lg font-semibold">{activeCbt.title}</h3>
                <p className="text-xs text-slate-500">{activeCbt.subjectName} · {activeCbt.className}</p>
              </div>
              <button onClick={() => setActiveCbt(null)} className="text-xs px-3 py-1 rounded border border-slate-200 dark:border-slate-700">Tutup</button>
            </div>

            {activeCbt.itemType === 'Tugas' ? (
              <div className="space-y-3">
                <textarea rows={4} value={taskAnswer} onChange={(e) => setTaskAnswer(e.target.value)} placeholder="Tulis jawaban atau ringkasan tugas Anda..." className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                <input type="file" onChange={(e) => setTaskFile(e.target.files?.[0]?.name || '')} className="text-xs" />
                <button onClick={handleSubmitCbt} className="px-4 py-2 bg-brand hover:bg-brand-hover text-white text-sm font-medium rounded-lg">Kumpulkan Tugas</button>
              </div>
            ) : cbtResult ? (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-semibold">
                    <CheckCircle2 className="w-5 h-5" />
                    Hasil Penilaian Otomatis CBT
                  </div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-300">{cbtResult.score} / 100</div>
                </div>
                <div className="space-y-3 max-h-80 overflow-y-auto">
                  {cbtResult.parsed.map((q, idx) => (
                    <div key={idx} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs space-y-1">
                      <div className="font-semibold">{idx + 1}. {q.prompt}</div>
                      <div className="text-emerald-700 dark:text-emerald-400">Kunci Jawaban: {q.options[q.correctIdx]}</div>
                      <div className="text-slate-600 dark:text-slate-400">Pembahasan: {q.explanation || '-'}</div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-4 max-h-[65vh] overflow-y-auto">
                {(activeCbt.questions || []).map(parseQuestion).map((q, idx) => (
                  <div key={idx} className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="text-sm font-medium">{idx + 1}. {q.prompt}</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt, oIdx) => (
                        <label key={oIdx} className="flex items-center gap-2 p-2 rounded border border-slate-200 dark:border-slate-700 text-xs cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                          <input
                            type="radio"
                            name={`q_${idx}`}
                            checked={selectedAnswers[idx] === oIdx}
                            onChange={() => setSelectedAnswers({ ...selectedAnswers, [idx]: oIdx })}
                          />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
                <button onClick={handleSubmitCbt} className="w-full py-2.5 bg-brand hover:bg-brand-hover text-white text-sm font-medium rounded-lg">
                  Selesaikan & Hitung Nilai Otomatis
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
