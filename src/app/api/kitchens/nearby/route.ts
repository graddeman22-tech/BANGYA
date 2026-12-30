import { NextResponse } from "next/server";
import { createClientServer } from "@/lib/supabase-server";

export async function GET(req: Request) {
  try {
    const supabase = await createClientServer();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const lat = parseFloat(searchParams.get("lat") || "0");
    const lng = parseFloat(searchParams.get("lng") || "0");
    const radius = parseInt(searchParams.get("radius") || "1000", 10);

    if (!lat || !lng) {
      return NextResponse.json({ error: "lat and lng required" }, { status: 400 });
    }

    const { data, error } = await supabase.rpc("kitchens_nearby", {
      lat,
      lng,
      radius_meters: radius,
    });

    if (error) throw error;

    return NextResponse.json({ kitchens: data || [] });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
