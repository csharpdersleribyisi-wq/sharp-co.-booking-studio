import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { updateServiceMock } from "@/lib/booking.functions";
import { updateServiceSchema } from "@/lib/booking-schema";
import type { Service } from "@/lib/shop-queries";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  service: Service | null;
};

export function EditServiceDialog({ open, onOpenChange, service }: Props) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [priceDollars, setPriceDollars] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open && service) {
      setName(service.name);
      setDescription(service.description);
      setPriceDollars((service.price_cents / 100).toFixed(service.price_cents % 100 === 0 ? 0 : 2));
      setDurationMinutes(String(service.duration_minutes));
      setError(null);
    }
  }, [open, service]);

  const saveService = useServerFn(updateServiceMock);
  const mutation = useMutation({
    mutationFn: () => {
      if (!service) throw new Error("No service selected");
      const priceNum = Number(priceDollars);
      const durationNum = Number(durationMinutes);
      if (!Number.isFinite(priceNum) || priceNum < 0) {
        throw new Error("Enter a valid non-negative price.");
      }
      if (!Number.isInteger(durationNum) || durationNum < 5 || durationNum > 240) {
        throw new Error("Duration must be a whole number between 5 and 240 minutes.");
      }
      const parsed = updateServiceSchema.safeParse({
        id: service.id,
        name,
        description,
        priceCents: Math.round(priceNum * 100),
        durationMinutes: durationNum,
      });
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? "Please check the service details.");
      }
      return saveService({ data: parsed.data });
    },
    onSuccess: async (res) => {
      if (!res.ok) {
        setError("Couldn't find that service.");
        return;
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["shop"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-bookings"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-history"] }),
      ]);
      toast.success("Service updated.");
      onOpenChange(false);
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : "Couldn't save service changes.");
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Edit service</DialogTitle>
          <DialogDescription>
            Changes appear immediately on the home page and booking menu.
          </DialogDescription>
        </DialogHeader>

        <form
          className="grid gap-4 py-2"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            mutation.mutate();
          }}
        >
          <div className="grid gap-2">
            <Label htmlFor="service-name">Service name</Label>
            <Input
              id="service-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="service-description">Description</Label>
            <Textarea
              id="service-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              maxLength={240}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="service-price">Price (USD)</Label>
              <Input
                id="service-price"
                type="number"
                min={0}
                step="0.50"
                value={priceDollars}
                onChange={(e) => setPriceDollars(e.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="service-duration">Duration (minutes)</Label>
              <Input
                id="service-duration"
                type="number"
                min={5}
                max={240}
                step={5}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
              />
            </div>
          </div>

          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}

          <DialogFooter>
            <Button variant="outline" type="button" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={mutation.isPending} className="font-semibold">
              {mutation.isPending ? "Saving…" : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
