import React, { useRef } from 'react';

// Pencil Icon for editing
const PencilIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className={className}>
        <path d="M5.433 13.917l1.262-3.155A4 4 0 017.58 9.42l6.92-6.918a2.121 2.121 0 013 3l-6.92 6.918c-.383.383-.84.685-1.343.886l-3.154 1.262a.5.5 0 01-.65-.65z" />
        <path d="M3.5 5.75c0-.69.56-1.25 1.25-1.25H10A.75.75 0 0010 3H4.75A2.75 2.75 0 002 5.75v9.5A2.75 2.75 0 004.75 18h9.5A2.75 2.75 0 0017 15.25V10a.75.75 0 00-1.5 0v5.25c0 .69-.56 1.25-1.25 1.25h-9.5c-.69 0-1.25-.56-1.25-1.25v-9.5z" />
    </svg>
);

interface AvatarProps {
  src: string;
  alt: string;
  onImageUpload: (base64Image: string) => void;
  resettable?: boolean;
  onReset?: () => void;
  disabled?: boolean;
}

const Avatar: React.FC<AvatarProps> = ({ src, alt, onImageUpload, resettable, onReset, disabled }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleImageClick = () => {
    if (disabled) return;
    fileInputRef.current?.click();
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        onImageUpload(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <div className={`relative ${!disabled ? 'group' : ''}`}>
      <img
        src={src}
        alt={alt}
        className="w-24 h-24 object-cover drop-shadow-[0_4px_8px_rgba(0,180,255,0.25)] rounded-full bg-slate-700/50 p-1 ring-2 ring-slate-600"
      />
      {!disabled && (
        <button
          onClick={handleImageClick}
          className="absolute inset-0 bg-black/60 rounded-full flex items-center justify-center text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
          aria-label={`Změnit ${alt}`}
        >
          <PencilIcon className="w-8 h-8" />
        </button>
      )}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        className="hidden"
        accept="image/png, image/jpeg, image/webp"
        disabled={disabled}
      />
      {!disabled && resettable && onReset && (
         <button 
            onClick={onReset} 
            className="absolute -bottom-1 -right-1 bg-slate-600 hover:bg-slate-500 text-white w-7 h-7 rounded-full flex items-center justify-center transition-colors text-xs font-bold ring-2 ring-slate-800"
            title="Obnovit výchozí obrázek"
          >
           ⟳
        </button>
      )}
    </div>
  );
};

export default Avatar;