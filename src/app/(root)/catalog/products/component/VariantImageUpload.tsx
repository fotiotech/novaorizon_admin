// components/VariantImageUploader.tsx
import React, { useEffect, useRef } from "react";
import { useFileUploader } from "@/hooks/useFileUploader";
import FilesUploader from "@/components/FilesUploader";

interface VariantImageUploaderProps {
  index: number;
  fieldCode: string;
  productId?: string;
  initialFiles?: string[];
  handleVariantChange: (
    index: number,
    field: string,
    value: string | number | string[],
  ) => void;
}

const VariantImageUploader: React.FC<VariantImageUploaderProps> = React.memo(
  ({ index, fieldCode, productId, initialFiles = [], handleVariantChange }) => {
    const safeInitialFiles = Array.isArray(initialFiles) ? initialFiles : [];

    const subfolder = `variants/variant-${index}/${fieldCode}`;
    const {
      files,
      loading,
      addFiles,
      removeFile,
      progressByName,
      failedFiles,
      retryFailed,
      clearFailed,
    } = useFileUploader(productId, safeInitialFiles, subfolder);

    const cbRef = useRef(handleVariantChange);
    useEffect(() => {
      cbRef.current = handleVariantChange;
    }, [handleVariantChange]);

    useEffect(() => {
      cbRef.current(index, fieldCode, files);
    }, [files, index, fieldCode]);

    const handleRemove = async (indexToRemove: number, fileUrl: string) => {
      await removeFile(indexToRemove, fileUrl);
    };

    return (
      <div className="space-y-1">
        <FilesUploader
          compact
          files={files}
          loading={loading}
          addFiles={addFiles}
          onRemove={handleRemove}
          progressByName={progressByName}
        />
        {failedFiles.length > 0 && (
          <div className="rounded-md bg-destructive/10 px-2 py-1.5 text-[11px] text-destructive">
            <p>{failedFiles[0].error}</p>
            <button
              type="button"
              onClick={() => {
                clearFailed();
                retryFailed();
              }}
              className="mt-1 font-medium underline"
            >
              Retry upload
            </button>
          </div>
        )}
      </div>
    );
  },
);

VariantImageUploader.displayName = "VariantImageUploader";

export default VariantImageUploader;