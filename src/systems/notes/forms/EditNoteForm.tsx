'use client';

import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useMemo } from 'react';
import Panel, { PanelSkeleton } from '@nebula-library/components/Panel';
import { useAppForm } from '@src/lib/components/form/form';
import FormFile from '@src/lib/components/form/FormFile';
import { editFileFormSchema } from '@src/lib/schemas/note';
import { useTRPC } from '@src/lib/trpc/react';
import type { FileDetails } from '@src/systems/notes/forms/CreateNoteForm';
import { useUploadToUploadURL } from '@src/systems/notes/hooks/useUploadToUploadURL';

interface EditNoteFormProps {
  file: {
    id: string;
    name: string;
    description?: string;
    handwritten: boolean;
    updatedAt: Date;
    prefix?: string;
    number?: string;
    sectionCode?: string;
    term?: string;
    year?: number;
  };
}

export default function EditNoteForm({
  file: existingFile,
}: EditNoteFormProps) {
  const api = useTRPC();
  const updateMutation = useMutation(api.file.update.mutationOptions());
  const transcribeMutation = useMutation(api.file.transcribe.mutationOptions());
  const uploadFile = useUploadToUploadURL();
  const router = useRouter();

  const defaultValues = useMemo<FileDetails>(() => {
    const sectionNumber = [existingFile.number, existingFile.sectionCode]
      .filter(Boolean)
      .join('.');

    return {
      file: null,
      name: existingFile.name,
      description: existingFile.description ?? '',
      section: [
        existingFile.prefix,
        sectionNumber,
        existingFile.term,
        existingFile.year,
      ]
        .filter(Boolean)
        .join(' '),
      prefix: '',
      number: '',
      sectionCode: '',
      term: '',
      year: 0,
      profFirst: '',
      profLast: '',
      handwritten: existingFile.handwritten,
    };
  }, [existingFile]);

  const form = useAppForm({
    defaultValues,
    onSubmit: async ({ value, formApi }) => {
      const selectedFile = value.file ?? null;

      const isFileDirty = !formApi.getFieldMeta('file')?.isDefaultValue;
      if (isFileDirty && selectedFile) {
        await uploadFile.mutateAsync({
          file: selectedFile,
          fileName: existingFile.id,
        });
        transcribeMutation.mutate({ id: existingFile.id });
      }

      return updateMutation.mutateAsync(
        {
          id: existingFile.id,
          name: value.name,
          description: value.description,
          handwritten: value.handwritten,
        },
        {
          onSuccess: () => router.push(`/notes/${existingFile.id}`),
        },
      );
    },
    validators: {
      onChange: editFileFormSchema.omit({ id: true }),
    },
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        e.stopPropagation();
        form.handleSubmit();
      }}
      className="w-full max-w-6xl"
    >
      <Panel heading="Edit Note" description="Update your note details.">
        {/* responsive layout */}
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
          {/* LEFT: file upload */}
          <div className="w-full lg:w-5/12 lg:shrink-0">
            <form.AppField name="file">
              {(field) => (
                <FormFile
                  label="File"
                  value={field.state.value ?? null}
                  existingFile={{
                    id: existingFile.id,
                    name: existingFile.name,
                    updatedAt: existingFile.updatedAt,
                  }}
                  onBlur={field.handleBlur}
                  onChange={(e) => {
                    const file = e.target.files?.[0] ?? null;
                    field.handleChange(file);
                  }}
                  isError={!field.state.meta.isValid}
                  helperText={
                    !field.state.meta.isValid
                      ? field.state.meta.errors
                          .map((err) => err?.message)
                          .join('. ') + '.'
                      : 'Max file size 5MB'
                  }
                />
              )}
            </form.AppField>
          </div>

          {/* RIGHT: inputs */}
          <div className="w-full lg:w-7/12">
            <div className="flex flex-col gap-4">
              <form.AppField name="name">
                {(field) => (
                  <field.TextField
                    label="Name"
                    placeholder="Example: Midterm Notes"
                    maxLength={100}
                    className="w-full"
                  />
                )}
              </form.AppField>

              <form.AppField name="description">
                {(field) => (
                  <field.TextField
                    label="Description"
                    multiline
                    minRows={4}
                    maxLength={1000}
                    helperText={
                      <span>
                        We support{' '}
                        <a
                          href="https://www.markdownguide.org/basic-syntax/"
                          rel="noreferrer"
                          target="_blank"
                          className="text-royal dark:text-cornflower-300 underline"
                        >
                          Markdown
                        </a>
                        !
                      </span>
                    }
                    className="w-full"
                  />
                )}
              </form.AppField>

              <form.AppField name="section">
                {(field) => (
                  <field.TextField
                    label="Section"
                    className="w-full"
                    helperText="Section is locked after note creation"
                    disabled
                  />
                )}
              </form.AppField>

              <form.AppField name="handwritten">
                {(field) => (
                  <field.Checkbox label="Handwritten"></field.Checkbox>
                )}
              </form.AppField>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <form.AppForm>
            <form.ResetButton />
          </form.AppForm>
          <form.AppForm>
            <form.SubmitButton />
          </form.AppForm>
        </div>
      </Panel>
    </form>
  );
}

export const EditNoteFormSkeleton = () => {
  return (
    <div className="flex max-w-full flex-col gap-4">
      <PanelSkeleton />
    </div>
  );
};
