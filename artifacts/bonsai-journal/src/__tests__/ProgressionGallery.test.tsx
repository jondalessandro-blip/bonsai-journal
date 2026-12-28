import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, render, screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// ---------------------------------------------------------------------------
// Mocks — must be hoisted before any imports that transitively pull them in.
// ---------------------------------------------------------------------------

// Mock navigation guard so it never intercepts in the test environment.
vi.mock("@/hooks/use-navigation-guard", () => ({
  useNavigationGuard: vi.fn(),
}));

// Mock photo upload hook — uploadPhoto is a hoisted ref so upload tests can
// control what it resolves to.
vi.mock("@/hooks/use-photo-upload", () => ({
  usePhotoUpload: () => ({
    uploadPhoto: mockUploadPhoto,
    isUploading: false,
    progress: 0,
    error: null,
  }),
}));

// Stub Lightbox so it doesn't need real DOM metrics, but still renders
// something we can inspect and interact with in tests.
vi.mock("@/components/Lightbox", () => ({
  Lightbox: ({
    src,
    alt,
    note,
    onSaveNote,
    onClose,
  }: {
    src: string;
    alt?: string;
    note?: string | null;
    onSaveNote?: (note: string) => Promise<void>;
    onClose: () => void;
  }) => (
    <div
      data-testid="lightbox"
      data-src={src}
      data-alt={alt ?? ""}
      data-note={note ?? ""}
    >
      <button aria-label="Close lightbox" onClick={onClose} />
      {onSaveNote && (
        <button onClick={() => void onSaveNote("saved note")}>Save lightbox note</button>
      )}
    </div>
  ),
}));

// ---------------------------------------------------------------------------
// Shared mutation mock refs (created with vi.hoisted so they can be referenced
// inside the vi.mock factory below without hoisting issues).
// ---------------------------------------------------------------------------
const {
  mockCreateMutate,
  mockUpdateMutate,
  mockUpdateMutateAsync,
  mockDeleteMutate,
  mockUpdateTreeMutate,
  mockUploadPhoto,
  mockInvalidateQueries,
  mockPhoto,
} = vi.hoisted(() => ({
  mockCreateMutate: vi.fn(),
  mockUpdateMutate: vi.fn(),
  mockUpdateMutateAsync: vi.fn(),
  mockDeleteMutate: vi.fn(),
  mockUpdateTreeMutate: vi.fn(),
  mockUploadPhoto: vi.fn(),
  mockInvalidateQueries: vi.fn(),
  mockPhoto: {
    id: "photo-1",
    treeId: "tree-abc",
    photoUrl: "https://example.com/photo.jpg",
    photoThumb: null,
    takenAt: "2024-03-15",
    note: null as string | null,
    createdAt: "2024-03-15T00:00:00Z",
  },
}));

function stubImageDimensions(width: number, height: number, willLoad = true) {
  class MockImage {
    naturalWidth = width;
    naturalHeight = height;
    complete = false;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;

    set src(_url: string) {
      if (!willLoad) return;
      queueMicrotask(() => {
        this.complete = true;
        this.onload?.();
      });
    }
  }

  vi.stubGlobal("Image", MockImage);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

// Mock the entire api-client-react so no real HTTP calls are made.
vi.mock("@workspace/api-client-react", () => {
  return {
    useListTreePhotos: () => ({ data: [mockPhoto], isLoading: false }),
    useCreateTreePhoto: () => ({ mutate: mockCreateMutate, isPending: false }),
    useUpdateTreePhoto: () => ({
      mutate: mockUpdateMutate,
      mutateAsync: mockUpdateMutateAsync,
      isPending: false,
    }),
    useDeleteTreePhoto: () => ({ mutate: mockDeleteMutate, isPending: false }),
    useUpdateTree: () => ({ mutate: mockUpdateTreeMutate, isPending: false }),
  };
});

// Mock useQueryClient so invalidateQueries is observable.
vi.mock("@tanstack/react-query", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-query")>();
  return {
    ...actual,
    useQueryClient: () => ({ invalidateQueries: mockInvalidateQueries }),
  };
});

// ---------------------------------------------------------------------------
// The component under test — imported AFTER all mocks are registered.
// ---------------------------------------------------------------------------
import { ProgressionGallery } from "@/components/ProgressionGallery";

// ---------------------------------------------------------------------------
// Test helpers
// ---------------------------------------------------------------------------

function makeClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

function renderGallery(treePhotoUrl?: string | null) {
  const client = makeClient();
  return render(
    <QueryClientProvider client={client}>
      <ProgressionGallery
        treeId="tree-abc"
        treePhotoUrl={treePhotoUrl}
      />
    </QueryClientProvider>,
  );
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

beforeEach(() => {
  mockPhoto.note = null;
});

describe("ProgressionGallery — date edit flow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Default: mutate calls onSuccess immediately so state updates complete.
    mockUpdateMutate.mockImplementation(
      (_vars: unknown, opts: { onSuccess?: () => void }) => {
        opts?.onSuccess?.();
      },
    );
  });

  it("renders the initial photo date", () => {
    renderGallery();
    expect(screen.getByText("Mar 15, 2024")).toBeInTheDocument();
  });

  it("enters edit mode when the date label is clicked", async () => {
    const user = userEvent.setup();
    renderGallery();

    await user.click(screen.getByText("Mar 15, 2024"));

    // A date input should appear — input[type=date] isn't a "textbox" role;
    // query it by its current value instead.
    expect(screen.getByDisplayValue("2024-03-15")).toBeInTheDocument();
    // Save (✓) and Cancel (✗) buttons appear.
    expect(screen.getByRole("button", { name: /save date/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /cancel/i })).toBeInTheDocument();
  });

  it("calls updatePhoto.mutate with the new date when ✓ is clicked", async () => {
    const user = userEvent.setup();
    renderGallery();

    // Enter edit mode.
    await user.click(screen.getByText("Mar 15, 2024"));

    // Change the date value.
    const dateInput = screen.getByDisplayValue("2024-03-15");
    await user.clear(dateInput);
    await user.type(dateInput, "2024-06-01");

    // Click the save button.
    await user.click(screen.getByRole("button", { name: /save date/i }));

    // updatePhoto.mutate must have been called with the correct arguments.
    expect(mockUpdateMutate).toHaveBeenCalledOnce();
    expect(mockUpdateMutate).toHaveBeenCalledWith(
      { id: "tree-abc", photoId: "photo-1", data: { takenAt: "2024-06-01" } },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
  });

  it("exits edit mode and invalidates queries after a successful save", async () => {
    const user = userEvent.setup();
    renderGallery();

    await user.click(screen.getByText("Mar 15, 2024"));

    // Click save without changing the date — still a valid save.
    await user.click(screen.getByRole("button", { name: /save date/i }));

    // onSuccess fired: edit mode should be gone and queries invalidated.
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: /save date/i })).toBeNull();
    });
    expect(mockInvalidateQueries).toHaveBeenCalled();
  });

  it("cancels editing without calling mutate when ✗ is clicked", async () => {
    const user = userEvent.setup();
    renderGallery();

    await user.click(screen.getByText("Mar 15, 2024"));
    await user.click(screen.getByRole("button", { name: /cancel/i }));

    // Edit mode exits without any network call.
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: /save date/i })).toBeNull();
    });
    expect(mockUpdateMutate).not.toHaveBeenCalled();
  });

  it("does not crash when save is clicked and the mutation succeeds", async () => {
    const user = userEvent.setup();

    // Guard against the original runtime failure: mutate must call onSuccess
    // and the component must not throw.
    expect(() => renderGallery()).not.toThrow();

    await user.click(screen.getByText("Mar 15, 2024"));
    await user.click(screen.getByRole("button", { name: /save date/i }));

    // Mutation ran and the component is still mounted without error.
    expect(mockUpdateMutate).toHaveBeenCalledOnce();
    expect(screen.getByText("Progression")).toBeInTheDocument();
  });

  it("does not call updatePhoto.mutate when the date field is empty", async () => {
    const user = userEvent.setup();
    renderGallery();

    // Enter edit mode.
    await user.click(screen.getByText("Mar 15, 2024"));

    // Clear the date input by firing a change event with an empty value.
    // (userEvent.clear on type="date" inputs is unreliable in JSDOM; fireEvent
    // directly sets the raw value and triggers the onChange handler.)
    const dateInput = screen.getByDisplayValue("2024-03-15");
    fireEvent.change(dateInput, { target: { value: "" } });

    // Click Save with an empty date.
    await user.click(screen.getByRole("button", { name: /save date/i }));

    // saveEdit must bail out early — mutate must never be called.
    expect(mockUpdateMutate).not.toHaveBeenCalled();
  });

  it("stays in edit mode when save is blocked by an empty date", async () => {
    const user = userEvent.setup();
    renderGallery();

    // Enter edit mode.
    await user.click(screen.getByText("Mar 15, 2024"));

    // Clear the date field.
    const dateInput = screen.getByDisplayValue("2024-03-15");
    fireEvent.change(dateInput, { target: { value: "" } });

    // Attempt to save.
    await user.click(screen.getByRole("button", { name: /save date/i }));

    // The component must remain in edit mode so the user can correct the date.
    expect(screen.getByRole("button", { name: /save date/i })).toBeInTheDocument();
  });

  it("shows an inline error message when save is attempted with an empty date", async () => {
    const user = userEvent.setup();
    renderGallery();

    // Enter edit mode.
    await user.click(screen.getByText("Mar 15, 2024"));

    // Clear the date field.
    const dateInput = screen.getByDisplayValue("2024-03-15");
    fireEvent.change(dateInput, { target: { value: "" } });

    // Attempt to save.
    await user.click(screen.getByRole("button", { name: /save date/i }));

    // An inline error message must be visible.
    expect(screen.getByText("Date is required")).toBeInTheDocument();
  });

  it("does not call updatePhoto.mutate when the date is syntactically non-empty but invalid", async () => {
    const user = userEvent.setup();
    renderGallery();

    // Enter edit mode.
    await user.click(screen.getByText("Mar 15, 2024"));

    // Inject a non-empty but invalid date string directly via fireEvent.
    const dateInput = screen.getByDisplayValue("2024-03-15");
    fireEvent.change(dateInput, { target: { value: "not-a-date" } });

    // Attempt to save.
    await user.click(screen.getByRole("button", { name: /save date/i }));

    // saveEdit must bail out — mutate must never be called.
    expect(mockUpdateMutate).not.toHaveBeenCalled();
  });

  it("clears the error message when the user enters a valid date", async () => {
    const user = userEvent.setup();
    renderGallery();

    // Enter edit mode and trigger the error.
    await user.click(screen.getByText("Mar 15, 2024"));
    const dateInput = screen.getByDisplayValue("2024-03-15");
    fireEvent.change(dateInput, { target: { value: "" } });
    await user.click(screen.getByRole("button", { name: /save date/i }));
    expect(screen.getByText("Date is required")).toBeInTheDocument();

    // Now type a valid date — error should clear.
    fireEvent.change(dateInput, { target: { value: "2024-09-01" } });
    expect(screen.queryByText("Date is required")).toBeNull();
  });
});

describe("ProgressionGallery — delete flow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Default: delete mutate calls onSuccess immediately.
    mockDeleteMutate.mockImplementation(
      (_vars: unknown, opts: { onSuccess?: () => void }) => {
        opts?.onSuccess?.();
      },
    );
  });

  it("shows confirmation UI when the trash icon is clicked", async () => {
    const user = userEvent.setup();
    renderGallery();

    // The trash button is present before confirmation.
    const trashBtn = screen.getByRole("button", { name: /delete photo/i });
    await user.click(trashBtn);

    // Confirmation buttons should now be visible.
    expect(screen.getByRole("button", { name: /^delete$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /cancel/i })).toBeInTheDocument();
    // The initial trash button should be gone.
    expect(screen.queryByRole("button", { name: /delete photo/i })).toBeNull();
  });

  it("calls deletePhoto.mutate with the correct photoId when Delete is confirmed", async () => {
    const user = userEvent.setup();
    renderGallery();

    await user.click(screen.getByRole("button", { name: /delete photo/i }));
    await user.click(screen.getByRole("button", { name: /^delete$/i }));

    expect(mockDeleteMutate).toHaveBeenCalledOnce();
    expect(mockDeleteMutate).toHaveBeenCalledWith(
      { id: "tree-abc", photoId: "photo-1" },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
  });

  it("does NOT call deletePhoto.mutate and clears confirm state when Cancel is clicked", async () => {
    const user = userEvent.setup();
    renderGallery();

    await user.click(screen.getByRole("button", { name: /delete photo/i }));

    // Confirm state is active — cancel it.
    await user.click(screen.getByRole("button", { name: /cancel/i }));

    // Mutate must never have been called.
    expect(mockDeleteMutate).not.toHaveBeenCalled();

    // Confirm UI is gone; the trash button is back.
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: /^delete$/i })).toBeNull();
    });
    expect(screen.getByRole("button", { name: /delete photo/i })).toBeInTheDocument();
  });
});

describe("ProgressionGallery — photo upload flow", () => {
  const uploadResult = {
    objectPath: "/photos/test.webp",
    serveUrl: "https://cdn.example.com/photos/test.webp",
    thumbUrl: "https://cdn.example.com/photos/test-thumb.webp",
  };

  beforeEach(() => {
    vi.clearAllMocks();
    stubImageDimensions(1600, 900);
    // Default: upload succeeds with both medium and thumb URLs.
    mockUploadPhoto.mockResolvedValue(uploadResult);
    // Default: createPhoto.mutate calls onSuccess immediately.
    mockCreateMutate.mockImplementation(
      (_vars: unknown, opts: { onSuccess?: () => void }) => {
        opts?.onSuccess?.();
      },
    );
  });

  it("calls createPhoto.mutate with correct photoUrl, photoThumb, and takenAt after a successful upload", async () => {
    renderGallery();

    const fileInput = document.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    const file = new File(["img-data"], "photo.jpg", { type: "image/jpeg" });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(mockCreateMutate).toHaveBeenCalledOnce();
    });

    expect(mockCreateMutate).toHaveBeenCalledWith(
      {
        id: "tree-abc",
        data: {
          photoUrl: uploadResult.serveUrl,
          photoThumb: uploadResult.thumbUrl,
          takenAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        },
      },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
  });

  it("uses a wide cover frame when a wide upload is promoted", async () => {
    renderGallery();

    const fileInput = document.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    const file = new File(["img-data"], "photo.jpg", { type: "image/jpeg" });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(mockUpdateTreeMutate).toHaveBeenCalledOnce();
    });

    expect(mockUpdateTreeMutate).toHaveBeenCalledWith({
      id: "tree-abc",
      data: {
        photoUrl: uploadResult.serveUrl,
        coverThumb: uploadResult.thumbUrl,
        coverPosition: {
          x: 50,
          y: 50,
          zoom: 1,
          frame: "landscape",
          fit: false,
        },
      },
    }, expect.any(Object));
  });

  it("omits photoThumb and clears coverThumb when the upload returns no thumbUrl", async () => {
    mockUploadPhoto.mockResolvedValue({
      objectPath: "/photos/test.webp",
      serveUrl: uploadResult.serveUrl,
      thumbUrl: null,
    });

    renderGallery();

    const fileInput = document.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    const file = new File(["img-data"], "photo.jpg", { type: "image/jpeg" });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(mockCreateMutate).toHaveBeenCalledOnce();
    });

    // photoThumb must be absent (not present as undefined or null key).
    const [createArgs] = mockCreateMutate.mock.calls[0];
    expect(createArgs.data).not.toHaveProperty("photoThumb");

    expect(mockUpdateTreeMutate).toHaveBeenCalledWith({
      id: "tree-abc",
      data: {
        photoUrl: uploadResult.serveUrl,
        coverThumb: null,
        coverPosition: {
          x: 50,
          y: 50,
          zoom: 1,
          frame: "landscape",
          fit: false,
        },
      },
    }, expect.any(Object));
  });

  it("does not call createPhoto.mutate or updateTree.mutate when uploadPhoto returns null", async () => {
    mockUploadPhoto.mockResolvedValue(null);

    renderGallery();

    const fileInput = document.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    const file = new File(["img-data"], "photo.jpg", { type: "image/jpeg" });
    fireEvent.change(fileInput, { target: { files: [file] } });

    // Give async handlers time to settle.
    await new Promise((r) => setTimeout(r, 50));

    expect(mockCreateMutate).not.toHaveBeenCalled();
    expect(mockUpdateTreeMutate).not.toHaveBeenCalled();
  });
});

describe("ProgressionGallery — cover selection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    stubImageDimensions(1600, 900);
    mockUpdateTreeMutate.mockImplementation(
      (_vars: unknown, opts: { onSuccess?: () => void }) => {
        opts?.onSuccess?.();
      },
    );
  });

  it("uses a portrait frame for a tall photo and resets its position", async () => {
    const user = userEvent.setup();
    stubImageDimensions(900, 1400);
    renderGallery();

    await user.click(screen.getByRole("button", { name: /set as cover/i }));

    expect(mockUpdateTreeMutate).toHaveBeenCalledWith(
      {
        id: "tree-abc",
        data: {
          photoUrl: "https://example.com/photo.jpg",
          coverThumb: null,
          coverPosition: { x: 50, y: 50, zoom: 1, frame: "portrait", fit: false },
        },
      },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
    expect(mockInvalidateQueries).toHaveBeenCalledWith({
      queryKey: ["/api/trees", "tree-abc"],
    });
    expect(mockInvalidateQueries).toHaveBeenCalledWith({
      queryKey: ["/api/trees"],
    });
  });

  it("uses landscape if the photo dimensions cannot be read within three seconds", async () => {
    vi.useFakeTimers();
    try {
      stubImageDimensions(0, 0, false);
      renderGallery();

      fireEvent.click(screen.getByRole("button", { name: /set as cover/i }));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(3000);
      });

      expect(mockUpdateTreeMutate).toHaveBeenCalledWith(
        {
          id: "tree-abc",
          data: {
            photoUrl: "https://example.com/photo.jpg",
            coverThumb: null,
            coverPosition: {
              x: 50,
              y: 50,
              zoom: 1,
              frame: "landscape",
              fit: false,
            },
          },
        },
        expect.objectContaining({ onSuccess: expect.any(Function) }),
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("marks the selected photo as the current cover", () => {
    renderGallery("https://example.com/photo.jpg");

    expect(screen.getByRole("button", { name: /current cover/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /set as cover/i })).toBeNull();
  });
});

describe("ProgressionGallery — lightbox", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("opens the lightbox with the correct src and alt when a photo tile is clicked", async () => {
    const user = userEvent.setup();
    renderGallery();

    // The lightbox must not be present before any interaction.
    expect(screen.queryByTestId("lightbox")).toBeNull();

    // Click the photo tile (the div with cursor-zoom-in).
    const tile = screen
      .getByRole("img", { name: /progression/i })
      .closest("div[class*='cursor-zoom-in']") as HTMLElement;
    await user.click(tile);

    // Lightbox must now be mounted with the photo's URL and formatted alt text.
    const lightbox = screen.getByTestId("lightbox");
    expect(lightbox).toBeInTheDocument();
    expect(lightbox).toHaveAttribute("data-src", "https://example.com/photo.jpg");
    expect(lightbox).toHaveAttribute("data-alt", "Progression — Mar 15, 2024");
  });

  it("passes the current note to the lightbox and saves only the note field", async () => {
    const user = userEvent.setup();
    mockPhoto.note = "Repotted after the spring flush";
    mockUpdateMutateAsync.mockResolvedValue(mockPhoto);
    renderGallery();

    expect(screen.getByLabelText("Photo has a note")).toHaveAttribute(
      "title",
      "This photo has a note",
    );
    const tile = screen
      .getByRole("img", { name: /progression/i })
      .closest("div[class*='cursor-zoom-in']") as HTMLElement;
    await user.click(tile);
    expect(screen.getByTestId("lightbox")).toHaveAttribute(
      "data-note",
      "Repotted after the spring flush",
    );

    await user.click(screen.getByRole("button", { name: "Save lightbox note" }));
    await waitFor(() => {
      expect(mockUpdateMutateAsync).toHaveBeenCalledWith({
        id: "tree-abc",
        photoId: "photo-1",
        data: { note: "saved note" },
      });
    });
    expect(mockInvalidateQueries).toHaveBeenCalledWith({
      queryKey: ["/api/trees", "tree-abc", "photos"],
    });
    expect(mockInvalidateQueries).toHaveBeenCalledWith({
      queryKey: ["/api/trees"],
    });
  });

  it("does NOT open the lightbox when the tile is clicked while delete-confirm is active for that photo", async () => {
    const user = userEvent.setup();
    renderGallery();

    // Activate the delete-confirm state for photo-1.
    await user.click(screen.getByRole("button", { name: /delete photo/i }));
    // Confirm UI is now visible.
    expect(screen.getByRole("button", { name: /^delete$/i })).toBeInTheDocument();

    // Click the tile — should be a no-op because confirmDeleteId === photo.id.
    const tile = screen
      .getByRole("img", { name: /progression/i })
      .closest("div[class*='cursor-zoom-in']") as HTMLElement;
    await user.click(tile);

    // Lightbox must remain unmounted.
    expect(screen.queryByTestId("lightbox")).toBeNull();
  });

  it("closes the lightbox (unmounts it) when the close handler is called", async () => {
    const user = userEvent.setup();
    renderGallery();

    // Open the lightbox.
    const tile = screen
      .getByRole("img", { name: /progression/i })
      .closest("div[class*='cursor-zoom-in']") as HTMLElement;
    await user.click(tile);
    expect(screen.getByTestId("lightbox")).toBeInTheDocument();

    // Trigger onClose via the stub's close button.
    await user.click(screen.getByRole("button", { name: /close lightbox/i }));

    // Lightbox must be unmounted.
    await waitFor(() => {
      expect(screen.queryByTestId("lightbox")).toBeNull();
    });
  });
});
