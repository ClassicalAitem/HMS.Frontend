import React, { useState, useEffect, useMemo } from 'react';
import { IoClose, IoChevronBack, IoChevronForward, IoDownload, IoImage } from 'react-icons/io5';
import { FaFilePdf, FaFile, FaFileWord } from 'react-icons/fa';
import mammoth from 'mammoth';
import DOMPurify from 'dompurify';

const AttachmentViewerModal = ({ isOpen, onClose, attachments = [], initialIndex = 0, title = "Attachments", previewMore = false }) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [docPreviewHtml, setDocPreviewHtml] = useState(null);
  const [docPreviewLoading, setDocPreviewLoading] = useState(false);

  useEffect(() => {
    if (isOpen && attachments.length > 0) {
      setCurrentIndex(Math.min(initialIndex, attachments.length - 1));
    }
  }, [isOpen, initialIndex, attachments.length]);

  const currentAttachment = attachments[currentIndex];
  const isImage = currentAttachment && (/\.(jpg|jpeg|png|gif|webp)$/i.test(currentAttachment.name || currentAttachment.filename || '') ||
    /^image\//i.test(currentAttachment.mimetype || ''));
  const isPdf = currentAttachment && (/\.pdf$/i.test(currentAttachment.name || currentAttachment.filename || '') ||
    currentAttachment.mimetype === 'application/pdf');
  const isWord = currentAttachment && (
    /\.docx?$/i.test(currentAttachment.name || currentAttachment.filename || '') ||
    currentAttachment.mimetype === 'application/msword' ||
    currentAttachment.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  );

  // Consultations take any type of file, so they also show PDFs, text, sound and video
  const fileName = currentAttachment?.name || '';
  const mimetype = currentAttachment?.mimetype || '';
  const extraKind = !previewMore || !currentAttachment ? null
    : isPdf ? 'pdf'
    : /^text\//i.test(mimetype) || /\.(txt|csv|log)$/i.test(fileName) ? 'text'
    : /^video\//i.test(mimetype) ? 'video'
    : /^audio\//i.test(mimetype) ? 'audio'
    : null;
  const extraText = useMemo(
    () => (extraKind === 'text' ? new TextDecoder().decode(currentAttachment.data) : ''),
    [extraKind, currentAttachment]
  );
  const [extraUrl, setExtraUrl] = useState(null);
  const [failedPicture, setFailedPicture] = useState(null);

  useEffect(() => {
    if (!isOpen || !extraKind || extraKind === 'text') return undefined;
    const type = extraKind === 'pdf' ? 'application/pdf' : mimetype;
    const url = URL.createObjectURL(new Blob([currentAttachment.data], { type }));
    setExtraUrl(url);
    return () => {
      setExtraUrl(null);
      URL.revokeObjectURL(url);
    };
  }, [isOpen, extraKind, mimetype, currentAttachment]);

  const getArrayBuffer = () => {
    const data = currentAttachment?.data;
    if (!data) return null;
    if (data instanceof ArrayBuffer) return data;
    if (data instanceof Uint8Array) return data.buffer;
    if (data?.type === 'Buffer' && Array.isArray(data.data)) {
      return new Uint8Array(data.data).buffer;
    }
    if (typeof data === 'string') {
      const base64 = data.startsWith('data:') ? data.split(',')[1] : data;
      const binary = atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      return bytes.buffer;
    }
    return null;
  };

  useEffect(() => {
    if (!isOpen || !isWord || !currentAttachment) {
      setDocPreviewHtml(null);
      return;
    }
    const arrayBuffer = getArrayBuffer();
    if (!arrayBuffer) {
      setDocPreviewHtml(null);
      return;
    }
    setDocPreviewLoading(true);
    mammoth.convertToHtml({ arrayBuffer })
      .then((result) => setDocPreviewHtml(result.value))
      .catch((err) => {
        console.error("Word preview failed:", err);
        setDocPreviewHtml(null);
      })
      .finally(() => setDocPreviewLoading(false));
  }, [isOpen, currentIndex, currentAttachment]);

  if (!isOpen || !attachments || attachments.length === 0) return null;

    const handlePrevious = () => {
    setCurrentIndex((prev) => (prev === 0 ? attachments.length - 1 : prev - 1));
  };

  const handleNext = () => {
    setCurrentIndex((prev) => (prev === attachments.length - 1 ? 0 : prev + 1));
  };

const handleDownload = (file) => {
  if (!file.data) return;

  let blob;
  if (file.data instanceof Uint8Array) {
    blob = new Blob([file.data], { type: file.mimetype });
  } else if (file.data.type === 'Buffer' && Array.isArray(file.data.data)) {
    // Handle Buffer object from backend
    const uint8Array = new Uint8Array(file.data.data);
    blob = new Blob([uint8Array], { type: file.mimetype });
  } else if (typeof file.data === "string" && file.data.startsWith("data:")) {
    // Already a data URL
    blob = dataURLtoBlob(file.data);
  } else {
    console.warn("Unsupported file format", file);
    return;
  }

  // Convert .webp to .png if needed
  if (file.mimetype === "image/webp") {
    const img = new Image();
    const url = URL.createObjectURL(blob);
    img.src = url;

    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0);

      canvas.toBlob((pngBlob) => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(pngBlob);
        a.download = (file.filename?.replace(/\.webp$/i, ".png")) || "file.png";
        a.click();
        URL.revokeObjectURL(a.href);
      }, "image/png");

      URL.revokeObjectURL(url);
    };

    return;
  }

  // Otherwise, download as is
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = file.filename || "file";
  a.click();
  URL.revokeObjectURL(a.href);
};

// Helper: convert base64 dataURL to Blob
const dataURLtoBlob = (dataURL) => {
  const arr = dataURL.split(",");
  const mime = arr[0].match(/:(.*?);/)[1];
  const bstr = atob(arr[1]);
  let n = bstr.length;
  const u8arr = new Uint8Array(n);
  while (n--) u8arr[n] = bstr.charCodeAt(n);
  return new Blob([u8arr], { type: mime });
};

const getFileIcon = () => {
  if (isPdf) return <FaFilePdf className="w-16 h-16 text-red-500" />;
  if (isImage) return <IoImage className="w-16 h-16 text-blue-500" />;
  if (isWord) return <FaFileWord className="w-16 h-16 text-[#2b579a]" />;
  return <FaFile className="w-16 h-16 text-gray-500" />;
};

const getDataUrl = () => {
  if (!currentAttachment?.data) return null;

  if (typeof currentAttachment.data === 'string') {
    return currentAttachment.data.startsWith('data:') || currentAttachment.data.startsWith('http')
      ? currentAttachment.data
      : `data:${currentAttachment.mimetype};base64,${currentAttachment.data}`;
  }

  if (currentAttachment.data instanceof Uint8Array || currentAttachment.data instanceof ArrayBuffer) {
    const binary = Array.from(new Uint8Array(currentAttachment.data instanceof ArrayBuffer ? currentAttachment.data : currentAttachment.data))
      .map(b => String.fromCharCode(b)).join('');
    return `data:${currentAttachment.mimetype};base64,${btoa(binary)}`;
  }

  // ✅ Backend Buffer: { type: 'Buffer', data: [...] }
  if (currentAttachment.data?.type === 'Buffer' && Array.isArray(currentAttachment.data.data)) {
    const binary = currentAttachment.data.data.map(b => String.fromCharCode(b)).join('');
    return `data:${currentAttachment.mimetype};base64,${btoa(binary)}`;
  }

  return null;
};


  // ...rest of the component (handlePrevious, handleNext, handleDownload, dataURLtoBlob, getFileIcon, getDataUrl, return JSX) stays exactly as-is

  return (
    <>
      {/* Modal Backdrop */}
      {isOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" onClick={onClose}>
          {/* Modal Content */}
          <div
            className="bg-base-100 rounded-xl shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between p-4 border-b border-base-200">
              <h2 className="text-xl font-semibold text-base-content">
                {title}
                <span className="text-sm font-normal text-base-content/60 ml-2">
                  ({currentIndex + 1} of {attachments.length})
                </span>
              </h2>
              <button
                onClick={onClose}
                className="btn btn-ghost btn-circle btn-sm text-base-content/70 hover:bg-base-200"
              >
                <IoClose className="w-5 h-5" />
              </button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-auto flex flex-col items-center justify-center p-6 bg-base-200/20">
              {extraKind === 'text' ? (
                <pre className="w-full max-h-[60vh] overflow-auto bg-base-100 rounded-lg border border-base-200 p-4 text-sm whitespace-pre-wrap">{extraText}</pre>
              ) : extraKind === 'pdf' ? (
                extraUrl && <iframe src={`${extraUrl}#navpanes=0&view=FitH`} title={fileName || 'PDF'} className="w-full h-[65vh] rounded-lg bg-white" />
              ) : extraKind === 'video' ? (
                extraUrl && <video src={extraUrl} controls className="max-w-full max-h-[60vh] rounded-lg" />
              ) : extraKind === 'audio' ? (
                extraUrl && <audio src={extraUrl} controls className="w-full" />
              ) : isImage && currentAttachment?.data && failedPicture !== currentAttachment ? (
                <img
                  src={getDataUrl()}
                  alt={currentAttachment.name || 'attachment'}
                  onError={previewMore ? () => setFailedPicture(currentAttachment) : undefined}
                  className="max-w-full max-h-[60vh] object-contain rounded-lg"
                />
              ) : isPdf ? (
                <div className="flex flex-col items-center gap-4">
                  <FaFilePdf className="w-24 h-24 text-red-500" />
                  <p className="text-lg text-base-content font-medium">{currentAttachment.name || 'PDF Document'}</p>
                  <p className="text-sm text-base-content/60">PDF Preview not available</p>
                </div>
              ) : isWord ? (
                docPreviewLoading ? (
                  <div className="flex flex-col items-center gap-3">
                    <span className="loading loading-spinner loading-lg text-primary" />
                    <p className="text-sm text-base-content/60">Loading document…</p>
                  </div>
                ) : docPreviewHtml ? (
                  <div className="w-full max-h-[60vh] overflow-y-auto bg-white rounded-lg border border-base-200 p-6">
                    <div
                      className="prose prose-sm max-w-none text-left"
                      dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(docPreviewHtml) }}
                    />
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-4">
                    <FaFileWord className="w-24 h-24 text-[#2b579a]" />
                    <p className="text-lg text-base-content font-medium text-center">{currentAttachment.name || currentAttachment.filename || 'Word Document'}</p>
                    <p className="text-sm text-base-content/60">Preview not available — download to view</p>
                  </div>
                )
              ) : (
                <div className="flex flex-col items-center gap-4">
                  {getFileIcon()}
                  <p className="text-lg text-base-content font-medium text-center">{currentAttachment.name || currentAttachment.filename || 'File'}</p>
                  {currentAttachment.mimetype && (
                    <p className="text-sm text-base-content/60">
                      {previewMore ? 'This type of file cannot be shown here. Download it to open it.' : currentAttachment.mimetype}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between p-4 border-t border-base-200 gap-2">
              <button
                onClick={handlePrevious}
                disabled={attachments.length <= 1}
                className="btn btn-ghost btn-sm gap-2"
              >
                <IoChevronBack className="w-4 h-4" /> Previous
              </button>

              <div className="flex gap-2">
                {attachments.map((_, idx) => (
                  <button
                    key={idx}
                    onClick={() => setCurrentIndex(idx)}
                    className={`w-2 h-2 rounded-full transition-all ${
                      idx === currentIndex ? 'bg-primary w-4' : 'bg-base-300/50'
                    }`}
                  />
                ))}
              </div>

              <div className="flex gap-2">
                <button
                  onClick={(e) => { e.stopPropagation(); handleDownload(currentAttachment); }}
    className={previewMore ? 'btn btn-primary btn-sm gap-2' : 'bg-white p-1 rounded hover:bg-gray-100 border'}
    title="Download"
                >
                  <IoDownload className="w-4 h-4" />
                  {previewMore && 'Download'}
                </button>

                <button
                  onClick={handleNext}
                  disabled={attachments.length <= 1}
                  className="btn btn-ghost btn-sm gap-2"
                >
                  Next <IoChevronForward className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default AttachmentViewerModal;
