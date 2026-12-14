"use client";

// app/profile/address/page.tsx
// Address book for the signed-in staff/seller account.

import { useCallback, useEffect, useState } from "react";
import { Add, Delete, Edit, LocationOn } from "@mui/icons-material";
import { toast } from "react-hot-toast";
import { getUserAddresses, deleteAddress } from "@/lib/api/address";
import AddressForm from "../_component/AddressForm";

export default function AddressesPage() {
  const [showForm, setShowForm] = useState(false);
  const [editingAddress, setEditingAddress] = useState<any | null>(null);
  const [addresses, setAddresses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await getUserAddresses();
      setAddresses(Array.isArray(rows) ? rows : []);
    } catch (error) {
      console.error("Failed to load addresses", error);
      toast.error("Unable to load your addresses.");
      setAddresses([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleDelete = async (id: string) => {
    if (!window.confirm("Delete this address?")) return;
    setBusyId(id);
    try {
      await deleteAddress(id);
      toast.success("Address deleted.");
      await load();
    } catch (error: any) {
      toast.error(
        error?.response?.data?.error ??
          error?.message ??
          "Unable to delete the address.",
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mx-auto w-full max-w-4xl space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-foreground">
            Saved addresses
          </h1>
          <p className="text-sm text-muted-foreground">
            Delivery addresses used for orders and invoices.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingAddress(null);
            setShowForm(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          <Add sx={{ fontSize: 16 }} />
          Add address
        </button>
      </div>

      {(showForm || editingAddress) && (
        <AddressForm
          initialData={editingAddress ?? undefined}
          onSuccess={async () => {
            setShowForm(false);
            setEditingAddress(null);
            await load();
          }}
          onCancel={() => {
            setShowForm(false);
            setEditingAddress(null);
          }}
        />
      )}

      {loading ? (
        <div className="rounded-xl border border-border bg-card px-4 py-10 text-center text-sm text-muted-foreground">
          Loading addresses…
        </div>
      ) : addresses.length === 0 ? (
        <div className="flex flex-col items-center rounded-xl border border-border bg-card px-4 py-12 text-center">
          <LocationOn className="mb-2 h-6 w-6 text-muted-foreground" />
          <p className="text-sm font-medium text-foreground">No addresses yet</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Add an address to speed up future orders.
          </p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {addresses.map((address) => (
            <div
              key={address._id}
              className="rounded-xl border border-border bg-card p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    {address.label || "Address"}
                    {address.isDefault && (
                      <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                        Default
                      </span>
                    )}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {[
                      address.street,
                      address.city,
                      address.region,
                      address.country,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </p>
                  {address.phone && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {address.phone}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 gap-1">
                  <button
                    type="button"
                    aria-label="Edit address"
                    className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                    onClick={() => {
                      setEditingAddress(address);
                      setShowForm(false);
                    }}
                  >
                    <Edit fontSize="small" />
                  </button>
                  <button
                    type="button"
                    aria-label="Delete address"
                    disabled={busyId === address._id}
                    className="rounded-md p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-40"
                    onClick={() => void handleDelete(address._id)}
                  >
                    <Delete fontSize="small" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
