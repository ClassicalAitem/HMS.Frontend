import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import { FaFile, FaFileImage, FaFilePdf, FaFileWord, FaPaperclip } from 'react-icons/fa';
import { getConsultationFile } from '@/services/api/consultationAPI';
import AttachmentViewerModal from '@/components/modals/AttachmentViewerModal';
import { nameFromHeader } from '@/utils/consultationFiles';

const loadFile = async (fileId, index) => {
  const { data, headers } = await getConsultationFile(fileId);
  const name = nameFromHeader(headers['content-disposition'], `File ${index + 1}`);
  const mimetype = (headers['content-type'] || 'application/octet-stream').split(';')[0];
  return { id: fileId, name, filename: name, mimetype, data: new Uint8Array(data) };
};

const FileIcon = ({ file }) => {
  const className = 'w-10 h-10 text-base-content/40';
  if (file.mimetype === 'application/pdf') return <FaFilePdf className={className} />;
  if (/\.docx?$/i.test(file.name)) return <FaFileWord className={className} />;
  if (file.mimetype.startsWith('image/')) return <FaFileImage className={className} />;
  return <FaFile className={className} />;
};

const Thumbnail = ({ file }) => {
  const [failed, setFailed] = useState(false);
  const url = useMemo(
    () => (file.mimetype.startsWith('image/') ? URL.createObjectURL(new Blob([file.data], { type: file.mimetype })) : null),
    [file]
  );
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  if (!url || failed) {
    return (
      <div className="w-full h-32 bg-base-200 flex items-center justify-center">
        <FileIcon file={file} />
      </div>
    );
  }
  return <img src={url} alt={file.name} onError={() => setFailed(true)} className="w-full h-32 object-cover" />;
};

/** The files added to a consultation. They load when the first one is opened. */
const ConsultationAttachments = ({ fileIds }) => {
  const ids = fileIds || [];
  const [files, setFiles] = useState({});
  const [loading, setLoading] = useState(false);
  const [openId, setOpenId] = useState(null);

  if (ids.length === 0) return null;

  const loaded = ids.filter((id) => files[id]).map((id) => files[id]);

  const open = async (fileId) => {
    if (files[fileId]) {
      setOpenId(fileId);
      return;
    }
    setLoading(true);
    const missing = ids.filter((id) => !files[id]);
    const results = await Promise.allSettled(missing.map((id) => loadFile(id, ids.indexOf(id))));
    const found = {};
    results.forEach((result, i) => {
      if (result.status === 'fulfilled') found[missing[i]] = result.value;
    });
    setFiles((current) => ({ ...current, ...found }));
    setLoading(false);
    if (found[fileId]) setOpenId(fileId);
    else toast.error('This file could not be opened. Please try again.');
  };

  return (
    <div>
      <h4 className="text-xs font-bold uppercase tracking-wider text-base-content/60 mb-3 flex items-center gap-2">
        <FaPaperclip className="w-4 h-4" /> Attachments ({ids.length})
        {loading && <span className="loading loading-spinner loading-xs text-primary" />}
      </h4>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
        {ids.map((id, index) => (
          <button
            key={id}
            type="button"
            onClick={() => open(id)}
            disabled={loading}
            className="text-left rounded-lg overflow-hidden border border-base-300 hover:border-primary transition-all disabled:opacity-50"
          >
            {files[id] ? (
              <Thumbnail file={files[id]} />
            ) : (
              <div className="w-full h-32 bg-base-200 flex items-center justify-center">
                <FaFile className="w-10 h-10 text-base-content/40" />
              </div>
            )}
            <p className="p-2 border-t border-base-300 text-xs font-medium text-base-content truncate" title={files[id]?.name}>
              {files[id]?.name || `Open file ${index + 1}`}
            </p>
          </button>
        ))}
      </div>

      {/* On the page itself, so a window these files are shown in cannot cover or cut it */}
      {createPortal(
        <AttachmentViewerModal
          isOpen={openId !== null}
          onClose={() => setOpenId(null)}
          attachments={loaded}
          initialIndex={Math.max(0, loaded.findIndex((file) => file.id === openId))}
          title="Consultation Attachments"
          previewMore
        />,
        document.body
      )}
    </div>
  );
};

export default ConsultationAttachments;
