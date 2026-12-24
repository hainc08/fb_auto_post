import { useState, type FormEvent } from 'react';
import { Sparkles, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { domainsApi, ApiError, type ContentDomain, type PromptBrief, type PromptSuggestion } from '../api';
import { cleanTagInput } from './PostBits';

interface Props {
  /** Omit for a new domain */
  domain?: ContentDomain;
  /** Name already typed in the new-domain form */
  initialName?: string;
  onClose: () => void;
  onApplied: (domain: ContentDomain, message: string) => void;
}

const EMPTY: PromptBrief = { about: '', audience: '', selfName: '', readerName: '', kind: 'ADVICE', strict: true, avoid: '', knowledge: '', sample: '' };
/** 'STORY' is hidden: it failed the real-Gemini acceptance (spec §7); the server still supports it */
const KINDS: { value: PromptBrief['kind']; label: string }[] = [
  { value: 'ADVICE', label: 'Tư vấn – hướng dẫn' },
  { value: 'PRODUCT', label: 'Giới thiệu sản phẩm' },
];
const TITLES = ['Trả lời vài câu', 'Xem và viết thử', 'Áp dụng'];

interface Trial {
  post: string;
  hashtags: string[];
}

/** "AI gợi ý prompt": short brief → prompt set to read, edit and try → apply. Nothing is saved before the last step. */
export default function PromptSuggest({ domain, initialName = '', onClose, onApplied }: Props) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState(domain?.name ?? initialName);
  const [brief, setBrief] = useState<PromptBrief>({ ...EMPTY, ...domain?.promptBrief });
  const [bundle, setBundle] = useState<PromptSuggestion | null>(null);
  const [tags, setTags] = useState('');
  const [idea, setIdea] = useState('');
  const [compare, setCompare] = useState(false);
  const [trial, setTrial] = useState<{ next: Trial; current?: Trial } | null>(null);
  const [busy, setBusy] = useState<null | 'suggest' | 'try' | 'apply'>(null);
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);

  const format = domain?.formats.find((f) => f.isDefault);
  const setB = (key: keyof PromptBrief) => (e: { target: { value: string } }) => setBrief((b) => ({ ...b, [key]: e.target.value }));
  const setP = (key: 'writingPrompt' | 'imageGuide' | 'instructions' | 'example') => (e: { target: { value: string } }) =>
    setBundle((b) => b && { ...b, [key]: e.target.value });
  const finalBundle = () => {
    const { exampleSource: _source, questions: _questions, ...rest } = bundle!;
    return { ...rest, defaultHashtags: [...new Set(tags.split(/[,\s]+/).map(cleanTagInput).filter(Boolean))].slice(0, 10) };
  };

  async function act(key: 'suggest' | 'try' | 'apply', fn: () => Promise<void>) {
    setBusy(key);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof ApiError ? { message: e.message, code: e.code } : { message: 'Không thực hiện được. Thử lại sau.' });
    } finally {
      setBusy(null);
    }
  }

  function close() {
    if (busy) return;
    if (bundle && !confirm('Đóng và bỏ bộ prompt vừa gợi ý?')) return;
    onClose();
  }

  const suggest = () =>
    act('suggest', async () => {
      const res = (await domainsApi.suggestPrompt({ name, brief })).data;
      setBundle(res);
      setTags(res.defaultHashtags.join(' '));
      setTrial(null);
      setStep(1);
    });

  const tryIt = () =>
    act('try', async () => {
      setTrial(null);
      const [next, current] = await Promise.all([
        domainsApi.tryPrompt({ ...finalBundle(), name, idea: idea.trim() }),
        compare && format ? domainsApi.preview(format.id, { idea: idea.trim(), generate: true }) : undefined,
      ]);
      setTrial({ next: next.data, current: current && { post: current.data.post ?? '', hashtags: current.data.hashtags ?? [] } });
    });

  const apply = () =>
    act('apply', async () => {
      const set = finalBundle();
      if (domain) {
        const { domain: updated, writtenPosts } = (await domainsApi.applyPrompt(domain.id, { ...set, brief, expectedUpdatedAt: domain.updatedAt })).data;
        onApplied(updated, `Đã áp dụng. Bài mới sẽ viết theo bộ này.${writtenPosts ? ` ${writtenPosts} bài viết sẵn vẫn giữ nội dung cũ.` : ''}`);
      } else {
        const { instructions, example, ...fields } = set;
        const created = (await domainsApi.create({ ...fields, name, promptBrief: brief, format: { name: 'Bài chung', instructions, example: example || null, length: 'MEDIUM', withImage: true } })).data;
        onApplied(created, `Đã tạo lĩnh vực "${created.name}" kèm định dạng "Bài chung".`);
      }
    });

  function submit(e: FormEvent) {
    e.preventDefault();
    if (step === 0) void suggest();
    else if (step === 1) setStep(2);
    else void apply();
  }

  const current = (label: string, text: string | null | undefined) =>
    domain && (
      <details className="suggest-current">
        <summary>Xem {label} đang dùng</summary>
        <pre className="prompt-text">{text?.trim() || '(trống)'}</pre>
      </details>
    );
  const sample = (title: string, t: Trial) => (
    <div className="prompt-sample">
      <strong>{title}</strong>
      <p>{t.post}</p>
      {t.hashtags.length > 0 && <p className="muted">{t.hashtags.map((h) => `#${h}`).join(' ')}</p>}
    </div>
  );

  return (
    <div className="modal-overlay">
      <form className="modal-panel suggest-dialog" role="dialog" aria-modal="true" aria-labelledby="ps-title" onSubmit={submit}>
        <header className="modal-head">
          <div>
            <h2 id="ps-title">AI gợi ý prompt</h2>
            <p className="muted member-sub">Bước {step + 1}/3: {TITLES[step]}</p>
          </div>
          <button type="button" className="icon-btn" onClick={close} aria-label="Đóng">
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <div className="member-body" key={step}>
          {step === 0 && (
            <>
              {!domain && (
                <>
                  <label className="form-label" htmlFor="ps-name">Tên lĩnh vực</label>
                  <input id="ps-name" className="form-input" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="VD: Tiếng Nhật cho người đi làm" />
                </>
              )}
              <label className="form-label" htmlFor="ps-about">Fanpage làm gì, bán gì?</label>
              <textarea id="ps-about" className="form-textarea" rows={2} required maxLength={500} value={brief.about} onChange={setB('about')} />
              <label className="form-label" htmlFor="ps-audience">Ai đọc?</label>
              <input id="ps-audience" className="form-input" required maxLength={300} value={brief.audience} onChange={setB('audience')} placeholder="VD: Người đi làm 25–35 tuổi, mới học tiếng Nhật" />
              <div className="suggest-two">
                <div>
                  <label className="form-label" htmlFor="ps-self">Tự xưng</label>
                  <input id="ps-self" className="form-input" required maxLength={40} value={brief.selfName} onChange={setB('selfName')} placeholder="VD: bên em" />
                </div>
                <div>
                  <label className="form-label" htmlFor="ps-reader">Gọi người đọc</label>
                  <input id="ps-reader" className="form-input" required maxLength={40} value={brief.readerName} onChange={setB('readerName')} placeholder="VD: anh chị" />
                </div>
              </div>
              <span className="form-label" id="ps-kind">Kiểu bài chính</span>
              <div className="segmented" role="radiogroup" aria-labelledby="ps-kind">
                {KINDS.map((k) => (
                  <button key={k.value} type="button" role="radio" aria-checked={brief.kind === k.value} className={brief.kind === k.value ? 'active' : ''} onClick={() => setBrief((b) => ({ ...b, kind: k.value }))}>
                    {k.label}
                  </button>
                ))}
              </div>
              <label className="check-row">
                <input type="checkbox" checked={brief.strict} onChange={(e) => setBrief((b) => ({ ...b, strict: e.target.checked }))} />
                Lĩnh vực cần chính xác (sức khoẻ, nông nghiệp, tài chính, pháp lý)
              </label>
              <label className="form-label" htmlFor="ps-knowledge">Kiến thức đã kiểm chứng, mỗi dòng một ý (không bắt buộc)</label>
              <textarea id="ps-knowledge" className="form-textarea" rows={5} maxLength={5000} value={brief.knowledge} onChange={setB('knowledge')} />
              <p className="field-hint">AI chép nguyên văn phần này vào prompt. Càng đủ, bài càng ít sai. {brief.knowledge.length.toLocaleString('vi-VN')}/5.000 ký tự.</p>
              <label className="form-label" htmlFor="ps-avoid">Điều không được nói (không bắt buộc)</label>
              <textarea id="ps-avoid" className="form-textarea" rows={2} maxLength={1000} value={brief.avoid} onChange={setB('avoid')} />
              <label className="form-label" htmlFor="ps-sample">Một bài bạn ưng ý (không bắt buộc)</label>
              <textarea id="ps-sample" className="form-textarea" rows={4} maxLength={4000} value={brief.sample} onChange={setB('sample')} />
              <p className="field-hint">Dùng làm bài mẫu để AI theo cách trình bày.</p>
            </>
          )}

          {step === 1 && bundle && (
            <>
              {!brief.knowledge.trim() && (
                <p className="suggest-note" role="note">AI có thể viết sai chuyên môn. Hãy bổ sung kiến thức hoặc đọc kỹ từng bài trước khi đăng.</p>
              )}
              {bundle.questions.length > 0 && (
                <div className="suggest-note">
                  <strong>Còn thiếu.</strong> Quay lại bước 1 và thêm câu trả lời vào ô kiến thức để bài chính xác hơn:
                  <ul>{bundle.questions.map((q) => <li key={q}>{q}</li>)}</ul>
                </div>
              )}
              <label className="form-label" htmlFor="ps-w">Prompt viết bài</label>
              <textarea id="ps-w" className="form-textarea" rows={12} required maxLength={10000} value={bundle.writingPrompt} onChange={setP('writingPrompt')} />
              {current('prompt viết bài', domain?.writingPrompt)}
              <label className="form-label" htmlFor="ps-ins">Bố cục bài (định dạng mặc định)</label>
              <textarea id="ps-ins" className="form-textarea" rows={7} required maxLength={10000} value={bundle.instructions} onChange={setP('instructions')} />
              {current(`định dạng "${format?.name ?? ''}"`, format?.instructions)}
              <label className="form-label" htmlFor="ps-ex">Bài mẫu{bundle.exampleSource === 'ai' ? ' (AI viết, hãy đọc lại)' : ''}</label>
              <textarea id="ps-ex" className="form-textarea" rows={5} maxLength={4000} value={bundle.example} onChange={setP('example')} />
              {!bundle.example && <p className="field-hint">Chưa có bài mẫu. Bạn có thể dán một bài ưng ý vào đây để AI theo đúng cách trình bày.</p>}
              <label className="form-label" htmlFor="ps-img">Prompt tạo ảnh (tiếng Anh)</label>
              <textarea id="ps-img" className="form-textarea" rows={3} maxLength={2000} value={bundle.imageGuide} onChange={setP('imageGuide')} />
              {current('prompt tạo ảnh', domain?.imageGuide)}
              <label className="form-label" htmlFor="ps-tags">Hashtag mặc định, cách nhau bằng dấu cách</label>
              <input id="ps-tags" className="form-input" value={tags} onChange={(e) => setTags(e.target.value)} />

              <div className="suggest-try">
                <label className="form-label" htmlFor="ps-idea">Viết thử một ý tưởng</label>
                <input id="ps-idea" className="form-input" maxLength={500} value={idea} onChange={(e) => setIdea(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()} />
                {format && (
                  <label className="check-row">
                    <input type="checkbox" checked={compare} onChange={(e) => setCompare(e.target.checked)} />
                    So với bộ đang dùng
                  </label>
                )}
                <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn-secondary btn-sm" disabled={!!busy || !idea.trim()} onClick={tryIt}>
                    {busy === 'try' ? <div className="spinner" /> : <Sparkles size={14} aria-hidden="true" />} Viết thử
                  </button>
                  <span className="field-hint prompt-cost">Dùng {compare && format ? 2 : 1} lượt Gemini của bạn · không tạo bài</span>
                </div>
                {trial && (
                  <div className={trial.current ? 'suggest-two' : ''}>
                    {trial.current && sample('Bộ đang dùng', trial.current)}
                    {sample('Bộ mới', trial.next)}
                  </div>
                )}
              </div>
            </>
          )}

          {step === 2 &&
            (domain ? (
              <>
                <p style={{ margin: 0 }}>Áp dụng cho lĩnh vực <strong>{domain.name}</strong>:</p>
                <ul style={{ margin: 0, paddingLeft: 18 }}>
                  <li>Thay prompt viết bài, prompt tạo ảnh và hashtag mặc định.</li>
                  {format && (
                    <li>
                      Thay nội dung định dạng mặc định <strong>"{format.name}"</strong>
                      {format._count?.schedules ? `, đang được ${format._count.schedules} lịch dùng` : ''}. Các định dạng khác giữ nguyên.
                    </li>
                  )}
                  <li>Bài đã viết sẵn không đổi. Bài mới viết theo bộ này.</li>
                </ul>
                <p className="field-hint">Bạn có thể bấm "Hoàn tác về bộ trước" ở đầu màn Lĩnh vực. App chỉ giữ một bộ gần nhất.</p>
              </>
            ) : (
              <p style={{ margin: 0 }}>Tạo lĩnh vực <strong>{name}</strong> với bộ prompt này và định dạng "Bài chung".</p>
            ))}

          {error && (
            <p className="auth-error" role="alert">
              {error.message} {error.code === 'NO_GEMINI_KEY' && <Link to="/settings" target="_blank">Mở Cài đặt</Link>}
            </p>
          )}
        </div>

        <footer className="modal-foot">
          {step === 0 ? (
            <span className="field-hint prompt-cost">Gợi ý dùng 1 lượt Gemini của bạn</span>
          ) : (
            <button type="button" className="btn btn-secondary" disabled={!!busy} onClick={() => { setError(null); setStep(step - 1); }}>Quay lại</button>
          )}
          <button type="submit" className="btn btn-primary" disabled={!!busy}>
            {(busy === 'suggest' || busy === 'apply') && <div className="spinner" />}
            {step === 0 ? (bundle ? 'Gợi ý lại' : 'Gợi ý prompt') : step === 1 ? 'Tiếp tục' : domain ? 'Áp dụng' : 'Tạo lĩnh vực'}
          </button>
        </footer>
      </form>
    </div>
  );
}
