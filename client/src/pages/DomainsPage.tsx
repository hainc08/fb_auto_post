import { useEffect, useMemo, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Plus, Star, Archive, ArchiveRestore, Trash2, ImageIcon, Type, X, Sparkles, Undo2 } from 'lucide-react';
import { domainsApi, ApiError, LENGTH_LABEL, type ContentDomain, type ContentFormat } from '../api';
import { useToast } from '../components/Toast';
import FormatDrawer from '../components/FormatDrawer';
import PromptPreview from '../components/PromptPreview';
import PromptSuggest from '../components/PromptSuggest';
import { cleanTagInput } from '../components/PostBits';

export const DOMAINS_SEEN_KEY = 'autopost.domainsSeen';

interface Draft {
  name: string;
  /** "Prompt viết bài" */
  writingPrompt: string;
  /** "Prompt tạo ảnh" */
  imageGuide: string;
  reelInstructions: string;
  replyInstructions: string;
  firstCommentTemplate: string;
  replyHoldKeywords: string;
  defaultHashtags: string[];
}

const EMPTY: Draft = { name: '', writingPrompt: '', imageGuide: '', reelInstructions: '', replyInstructions: '', firstCommentTemplate: '', replyHoldKeywords: '', defaultHashtags: [] };
const NEW_FORMAT = {
  name: 'Bài chuẩn',
  instructions: 'Mở bằng 1 câu gây chú ý, 3–4 đoạn ngắn dễ đọc trên điện thoại, kết bằng lời mời bình luận.',
};

const toDraft = (d: ContentDomain): Draft => ({
  name: d.name,
  writingPrompt: d.writingPrompt ?? '',
  imageGuide: d.imageGuide ?? '',
  reelInstructions: d.reelInstructions ?? '',
  replyInstructions: d.replyInstructions ?? '',
  firstCommentTemplate: d.firstCommentTemplate ?? '',
  replyHoldKeywords: d.replyHoldKeywords ?? '',
  defaultHashtags: d.defaultHashtags ?? [],
});

/** Content domains: how AI writes (spec §6 "/domains"). */
export default function DomainsPage() {
  const toast = useToast();
  const [domains, setDomains] = useState<ContentDomain[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [tagDraft, setTagDraft] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [drawer, setDrawer] = useState<{ format?: ContentFormat } | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  /** The stored domain the form was filled from: tells unsaved edits, and lets the server refuse a form that is out of date */
  const [base, setBase] = useState<{ updatedAt?: string; draft: Draft }>({ draft: EMPTY });

  async function load(keep?: string) {
    try {
      const list = (await domainsApi.list(true)).data;
      setDomains(list);
      const next = keep && list.some((d) => d.id === keep) ? keep : list.find((d) => !d.isArchived)?.id ?? null;
      setSelectedId((cur) => (cur === 'new' && !keep ? cur : next));
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Không tải được lĩnh vực.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    try {
      localStorage.setItem(DOMAINS_SEEN_KEY, '1');
    } catch {
      /* private mode: the dashboard checklist just won't tick */
    }
  }, []);

  const selected = domains.find((d) => d.id === selectedId) ?? null;
  function fillForm(d: ContentDomain | null) {
    const next = d ? toDraft(d) : EMPTY;
    setDraft(next);
    setBase({ updatedAt: d?.updatedAt, draft: next });
    setTagDraft('');
  }
  useEffect(() => fillForm(selected), [selectedId, selected?.id]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(base.draft);

  const active = useMemo(() => domains.filter((d) => !d.isArchived), [domains]);
  const archived = useMemo(() => domains.filter((d) => d.isArchived), [domains]);
  const set = (key: Exclude<keyof Draft, 'defaultHashtags'>) => (value: string) => setDraft((d) => ({ ...d, [key]: value }));

  function addTags(raw: string) {
    const tags = raw.split(/[,\s]+/).map(cleanTagInput).filter(Boolean);
    if (tags.length) setDraft((d) => ({ ...d, defaultHashtags: [...new Set([...d.defaultHashtags, ...tags])].slice(0, 10) }));
    setTagDraft('');
  }

  function onTagKey(e: KeyboardEvent<HTMLInputElement>) {
    if (['Enter', ',', ' '].includes(e.key)) {
      e.preventDefault();
      addTags(tagDraft);
    }
  }

  async function run(key: string, fn: () => Promise<unknown>, done: string, keep?: string) {
    setBusy(key);
    try {
      await fn();
      toast.success(done);
      await load(keep);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Không lưu được.');
    } finally {
      setBusy(null);
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    const body = {
      name: draft.name,
      writingPrompt: draft.writingPrompt,
      imageGuide: draft.imageGuide,
      reelInstructions: draft.reelInstructions,
      replyInstructions: draft.replyInstructions,
      firstCommentTemplate: draft.firstCommentTemplate,
      replyHoldKeywords: draft.replyHoldKeywords,
      defaultHashtags: draft.defaultHashtags,
    };
    if (selectedId === 'new') {
      setBusy('save');
      try {
        const created = (await domainsApi.create({ ...body, format: NEW_FORMAT })).data;
        toast.success(`Đã tạo lĩnh vực "${created.name}" kèm định dạng "Bài chuẩn".`);
        await load(created.id);
      } catch (err) {
        toast.error(err instanceof ApiError ? err.message : 'Không tạo được.');
      } finally {
        setBusy(null);
      }
      return;
    }
    if (selected) {
      await run(
        'save',
        async () => fillForm((await domainsApi.update(selected.id, { ...body, expectedUpdatedAt: base.updatedAt })).data),
        'Đã lưu lĩnh vực.',
        selected.id
      );
    }
  }

  function openSuggest() {
    if (dirty && selected) return toast.info('Bạn đang có thay đổi chưa lưu. Hãy lưu lĩnh vực, hoặc tải lại trang để bỏ thay đổi, rồi mở gợi ý.');
    setSuggesting(true);
  }

  async function undoSuggestion(d: ContentDomain) {
    if (!confirm('Quay về bộ prompt trước khi áp dụng gợi ý? Các sửa đổi prompt, hashtag và định dạng đó làm từ lúc áp dụng tới giờ sẽ mất.')) return;
    await run(
      'undo',
      async () => {
        const res = (await domainsApi.restorePrompt(d.id)).data;
        fillForm(res.domain);
        if (!res.formatRestored) toast.info('Định dạng đã bị thay trước đây không còn, nên chỉ khôi phục được prompt và hashtag.');
      },
      'Đã quay về bộ prompt trước.',
      d.id
    );
  }

  if (loading) {
    return (
      <div className="loading-page">
        <div className="spinner spinner-lg" />
      </div>
    );
  }

  const count = (d: ContentDomain) =>
    `${d.formats.filter((f) => !f.isArchived).length} định dạng · ${d._count?.pages ?? 0} Page · ${d._count?.posts ?? 0} bài`;

  return (
    <div className="stack domains-page">
      <div className="page-header">
        <h1>Lĩnh vực nội dung</h1>
        <p>Mỗi lĩnh vực có một prompt viết bài, một prompt tạo ảnh và nhiều định dạng bài. Khi tạo bài bạn chọn lĩnh vực + định dạng.</p>
      </div>

      <div className="domains-grid">
        <aside className="card flush domain-list" aria-label="Danh sách lĩnh vực">
          {active.map((d) => (
            <button
              key={d.id}
              type="button"
              className={`domain-item ${d.id === selectedId ? 'selected' : ''}`}
              aria-current={d.id === selectedId}
              onClick={() => setSelectedId(d.id)}
            >
              <span className="name">{d.name}</span>
              <span className="muted">{count(d)}</span>
            </button>
          ))}
          <button type="button" className="domain-item add" onClick={() => setSelectedId('new')} disabled={domains.length >= 20}>
            <Plus size={15} aria-hidden="true" /> Lĩnh vực mới
          </button>
          {archived.length > 0 && (
            <>
              <button type="button" className="link-btn domain-archived-toggle" onClick={() => setShowArchived((v) => !v)}>
                {showArchived ? 'Ẩn' : 'Xem'} {archived.length} lĩnh vực đã lưu trữ
              </button>
              {showArchived &&
                archived.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    className={`domain-item archived ${d.id === selectedId ? 'selected' : ''}`}
                    onClick={() => setSelectedId(d.id)}
                  >
                    <span className="name">{d.name}</span>
                    <span className="muted">Đã lưu trữ · {count(d)}</span>
                  </button>
                ))}
            </>
          )}
        </aside>

        {selectedId && (
          <div className="stack" style={{ minWidth: 0 }}>
            <form className="card stack domain-form" onSubmit={save} key={selectedId}>
              <div className="row domain-form-head">
                <h2 className="card-title">{selectedId === 'new' ? 'Lĩnh vực mới' : draft.name || 'Lĩnh vực'}</h2>
                {selected?.isArchived && <span className="badge badge-draft">Đã lưu trữ</span>}
                <div className="row domain-suggest-actions">
                  {selected?.promptBackupAt && (
                    <button type="button" className="btn btn-secondary btn-sm" disabled={!!busy} onClick={() => undoSuggestion(selected)}>
                      <Undo2 size={14} aria-hidden="true" /> Hoàn tác về bộ trước ({new Date(selected.promptBackupAt).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })})
                    </button>
                  )}
                  <button type="button" className="btn btn-secondary btn-sm" disabled={!!busy} onClick={openSuggest}>
                    <Sparkles size={14} aria-hidden="true" /> AI gợi ý prompt
                  </button>
                </div>
              </div>

              <fieldset className="domain-block">
                <legend>Thông tin</legend>
                <label className="form-label" htmlFor="d-name">Tên lĩnh vực</label>
                <input
                  id="d-name"
                  className="form-input"
                  required
                  maxLength={80}
                  value={draft.name}
                  onChange={(e) => set('name')(e.target.value)}
                  placeholder="VD: Tiếng Nhật cho người đi làm"
                />
              </fieldset>

              <fieldset className="domain-block">
                <legend>Prompt viết bài</legend>
                <textarea
                  id="d-writing"
                  aria-label="Prompt viết bài"
                  className="form-textarea"
                  rows={12}
                  maxLength={10000}
                  value={draft.writingPrompt}
                  onChange={(e) => set('writingPrompt')(e.target.value)}
                  placeholder={'Viết cho ai, giọng văn ra sao, điều luôn làm / không bao giờ làm.\nVD: Viết cho bà con nông dân miền Tây, xưng em gọi anh chị, giọng gần gũi như người trong nghề. Không nêu giá, không hứa khỏi bệnh 100%.'}
                />
                <p className="field-hint">
                  Dùng cho mọi bài của lĩnh vực này, cùng với "Định dạng bài" bên dưới. Có thể dùng {'{{page_name}}'} để chèn tên Page. {draft.writingPrompt.length.toLocaleString('vi-VN')}/10.000 ký tự.
                </p>
                {selected?.formats.some((f) => f.legacyPrompt && !f.isArchived) && (
                  <p className="field-hint">
                    Lưu ý: định dạng có nhãn "Prompt cũ" vẫn viết theo prompt cũ của nó và không dùng ô này. Muốn bài theo prompt mới, hãy chọn hoặc đặt mặc định một định dạng khác.
                  </p>
                )}
              </fieldset>

              <fieldset className="domain-block">
                <legend>Prompt tạo ảnh</legend>
                <textarea
                  id="d-image"
                  aria-label="Prompt tạo ảnh (tiếng Anh)"
                  className="form-textarea"
                  rows={4}
                  maxLength={2000}
                  value={draft.imageGuide}
                  onChange={(e) => set('imageGuide')(e.target.value)}
                  placeholder="Tiếng Anh, VD: watercolor illustration, warm morning light, Vietnamese rice field, no text"
                />
                <p className="field-hint">Phong cách ghép vào trước mô tả ảnh của từng bài. {draft.imageGuide.length.toLocaleString('vi-VN')}/2.000 ký tự.</p>
              </fieldset>

              <details className="domain-more">
                <summary>Cài đặt khác: hashtag, Reel, trả lời bình luận, bình luận đầu</summary>
                <fieldset className="domain-block">
                  <legend>Hashtag mặc định</legend>
                  <div className="tag-input" onClick={(e) => (e.currentTarget.querySelector('input') as HTMLInputElement)?.focus()}>
                    {draft.defaultHashtags.map((t) => (
                      <span key={t} className="tag-chip">
                        #{t}
                        <button
                          type="button"
                          onClick={() => setDraft((d) => ({ ...d, defaultHashtags: d.defaultHashtags.filter((x) => x !== t) }))}
                          aria-label={`Xoá #${t}`}
                        >
                          <X size={11} aria-hidden="true" />
                        </button>
                      </span>
                    ))}
                    <input
                      value={tagDraft}
                      aria-label="Thêm hashtag mặc định"
                      placeholder={draft.defaultHashtags.length ? '' : 'Gõ rồi Enter · tối đa 10, được thêm vào mọi bài'}
                      onChange={(e) => setTagDraft(e.target.value)}
                      onKeyDown={onTagKey}
                      onBlur={() => addTags(tagDraft)}
                    />
                  </div>
                </fieldset>

                <fieldset className="domain-block">
                  <legend>Kịch bản Reel</legend>
                  <label htmlFor="d-reel" className="form-label">Hướng dẫn viết kịch bản Reel</label>
                  <textarea
                    id="d-reel"
                    className="form-textarea"
                    rows={4}
                    maxLength={2000}
                    value={draft.reelInstructions}
                    onChange={(e) => set('reelInstructions')(e.target.value)}
                    placeholder="VD: Kể một câu chuyện ngắn 60–90 từ về một nhân viên văn phòng. Cảnh đầu là tình huống cụ thể, cảnh giữa là mẹo đã dùng, cảnh cuối là kết quả và một câu hỏi cho người xem."
                  />
                  <p className="field-hint">Dùng khi bấm "AI viết kịch bản" trong Tạo Reel từ bài. Để trống: mở bằng câu hỏi gây tò mò, một ý chính, lời kêu gọi (40–100 từ).</p>
                </fieldset>

                <fieldset className="domain-block">
                  <legend>Trả lời bình luận</legend>
                  <label htmlFor="d-reply" className="form-label">Hướng dẫn trả lời bình luận</label>
                  <textarea
                    id="d-reply"
                    className="form-textarea"
                    rows={4}
                    maxLength={2000}
                    value={draft.replyInstructions}
                    onChange={(e) => set('replyInstructions')(e.target.value)}
                    placeholder="VD: Xưng em, gọi anh/chị/bà con. Hỏi giá hoặc nơi mua thì mời nhắn tin cho Page. Hỏi liều lượng thì nhắc xem hướng dẫn trên nhãn."
                  />
                  <p className="field-hint">Dùng khi Page bật "AI trả lời bình luận" (Kênh Facebook). Để trống: trả lời ngắn gọn, thân thiện, không bịa thông tin ngoài bài viết.</p>
                  <label htmlFor="d-hold" className="form-label">Từ khoá không tự gửi</label>
                  <textarea
                    id="d-hold"
                    className="form-textarea"
                    rows={2}
                    maxLength={2000}
                    value={draft.replyHoldKeywords}
                    onChange={(e) => set('replyHoldKeywords')(e.target.value)}
                    placeholder="VD: giá, bao nhiêu, khiếu nại, hoàn tiền, hàng giả"
                  />
                  <p className="field-hint">
                    Khi Page bật "Tự gửi", bình luận có một trong các từ này (cách nhau bằng dấu phẩy hoặc xuống dòng) không được tự trả lời mà chờ bạn duyệt. Bình luận có link hoặc số điện thoại luôn chờ duyệt. Để trống: dùng danh sách có sẵn (giá, bao nhiêu, lừa đảo, khiếu nại, hoàn tiền, đổi trả, bảo hành, hàng giả, thất vọng…).
                  </p>
                </fieldset>

                <fieldset className="domain-block">
                  <legend>Bình luận đầu</legend>
                  <label htmlFor="d-first" className="form-label">Bình luận đầu (tự động sau khi đăng bài)</label>
                  <textarea
                    id="d-first"
                    className="form-textarea"
                    rows={3}
                    maxLength={2000}
                    value={draft.firstCommentTemplate}
                    onChange={(e) => set('firstCommentTemplate')(e.target.value)}
                    placeholder="VD: Sản phẩm trong bài: https://example.com/sp"
                  />
                  <p className="field-hint">Sau khi bài lên mỗi Page, app đăng nội dung này làm bình luận đầu của Page đó. Để trống: không đăng bình luận đầu. Viết <code>{'{san_pham}'}</code> để chèn link các sản phẩm affiliate của bài vào đúng chỗ đó; không có thì link được thêm ở cuối.</p>
                </fieldset>
              </details>

              <div className="row domain-actions">
                {selected && (
                  <>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={!!busy}
                      onClick={() =>
                        run(
                          'archive',
                          async () => {
                            const { updatedAt } = (await domainsApi.update(selected.id, { isArchived: !selected.isArchived, expectedUpdatedAt: base.updatedAt })).data;
                            setBase((b) => ({ ...b, updatedAt }));
                          },
                          selected.isArchived ? 'Đã dùng lại lĩnh vực.' : 'Đã lưu trữ — các Page dùng lĩnh vực này làm mặc định được bỏ chọn.',
                          selected.id
                        )
                      }
                    >
                      {selected.isArchived ? <ArchiveRestore size={14} aria-hidden="true" /> : <Archive size={14} aria-hidden="true" />}
                      {selected.isArchived ? 'Dùng lại' : 'Lưu trữ'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm danger-hover"
                      disabled={!!busy}
                      aria-label="Xoá lĩnh vực"
                      onClick={() => run('delete', () => domainsApi.remove(selected.id), `Đã xoá "${selected.name}".`)}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </>
                )}
                <button type="submit" className="btn btn-primary" disabled={!!busy} style={{ marginLeft: 'auto' }}>
                  {busy === 'save' && <div className="spinner" />} {selectedId === 'new' ? 'Tạo lĩnh vực' : 'Lưu lĩnh vực'}
                </button>
              </div>
            </form>

            {selected && (
              <section className="card stack" aria-labelledby="formats-title">
                <div className="row">
                  <h2 id="formats-title" className="card-title" style={{ flex: 1 }}>Định dạng bài</h2>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setDrawer({})} disabled={selected.formats.length >= 10}>
                    <Plus size={14} aria-hidden="true" /> Định dạng
                  </button>
                </div>
                <div className="format-grid">
                  {selected.formats.map((f) => (
                    <article key={f.id} className={`format-card ${f.isArchived ? 'archived' : ''}`}>
                      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                        <strong className="format-name">{f.name}</strong>
                        {f.isDefault && (
                          <span className="badge badge-published">
                            <Star size={11} aria-hidden="true" /> Mặc định
                          </span>
                        )}
                        {f.legacyPrompt && <span className="badge badge-draft">Prompt cũ</span>}
                        {f.isArchived && <span className="badge badge-draft">Lưu trữ</span>}
                      </div>
                      <p className="format-meta">
                        {LENGTH_LABEL[f.length]} ·{' '}
                        {f.withImage ? (
                          <>
                            <ImageIcon size={12} aria-hidden="true" /> Có ảnh
                          </>
                        ) : (
                          <>
                            <Type size={12} aria-hidden="true" /> Chỉ chữ
                          </>
                        )}{' '}
                        · {f._count?.posts ?? 0} bài
                      </p>
                      <p className="format-ins">{f.instructions}</p>
                      <div className="row" style={{ gap: 6 }}>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setDrawer({ format: f })}>Sửa</button>
                        {!f.isDefault && !f.isArchived && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={!!busy}
                            onClick={() =>
                              run(`default:${f.id}`, () => domainsApi.updateFormat(f.id, { isDefault: true }), `"${f.name}" là định dạng mặc định.`, selected.id)
                            }
                          >
                            Đặt mặc định
                          </button>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}

            {selected && selected.formats.some((f) => !f.isArchived) && (
              <section className="card stack" aria-labelledby="try-title">
                <h2 id="try-title" className="card-title">Xem prompt & thử viết</h2>
                <PromptPreview key={selected.id} formats={selected.formats.filter((f) => !f.isArchived)} />
              </section>
            )}
          </div>
        )}
      </div>

      {suggesting && (
        <PromptSuggest
          domain={selected ?? undefined}
          initialName={draft.name}
          onClose={() => setSuggesting(false)}
          onApplied={async (d, message) => {
            setSuggesting(false);
            toast.success(message);
            if (selected) fillForm(d);
            await load(d.id);
          }}
        />
      )}

      {drawer && selected && (
        <FormatDrawer
          domainId={selected.id}
          format={drawer.format}
          onClose={() => setDrawer(null)}
          onSaved={() => {
            setDrawer(null);
            void load(selected.id);
          }}
        />
      )}
    </div>
  );
}
