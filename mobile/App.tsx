import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { NavigationContainer } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import * as Notifications from "expo-notifications";
import { apiRequest, formatINR, getStoredToken, setStoredToken } from "./src/api/client";

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

interface PropertyItem {
  id: string;
  slug: string;
  title: string;
  category: string;
  price_inr: string | number;
  bedrooms: number;
  area_sqft: number;
  city_name: string;
  locality_name: string;
  primary_image?: string;
  verification_status: string;
}

function HomeScreen({ navigation }: { navigation: any }) {
  const [items, setItems] = useState<PropertyItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ properties: PropertyItem[] }>("/api/properties?featuredOnly=true&limit=6")
      .then((d) => setItems(d.properties))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.eyebrow}>QUICKESTATE INDIA</Text>
        <Text style={styles.heroTitle}>Your Dream Property. Just 5 Minutes Away.</Text>
        <Text style={styles.subtitle}>
          Bengaluru • Hyderabad • Pune • Mumbai
        </Text>

        {loading ? (
          <ActivityIndicator style={{ marginTop: 24 }} />
        ) : (
          items.map((item) => (
            <Pressable
              key={item.id}
              style={styles.card}
              onPress={() => navigation.navigate("PropertyDetail", { slug: item.slug })}
            >
              {item.primary_image ? (
                <Image source={{ uri: item.primary_image }} style={styles.cardImage} />
              ) : null}
              <View style={styles.cardBody}>
                <Text style={styles.cardTitle}>{item.title}</Text>
                <Text style={styles.cardMeta}>
                  {item.locality_name}, {item.city_name} • {item.area_sqft} sq.ft
                </Text>
                <Text style={styles.cardPrice}>{formatINR(item.price_inr)}</Text>
              </View>
            </Pressable>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function ExploreScreen({ navigation }: { navigation: any }) {
  const [city, setCity] = useState("");
  const [items, setItems] = useState<PropertyItem[]>([]);

  const search = useCallback(() => {
    const q = city ? `?city=${encodeURIComponent(city.toLowerCase())}` : "";
    apiRequest<{ properties: PropertyItem[] }>(`/api/properties${q}`)
      .then((d) => setItems(d.properties))
      .catch(() => {});
  }, [city]);

  useEffect(() => {
    search();
  }, [search]);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.searchBox}>
        <TextInput
          value={city}
          onChangeText={setCity}
          placeholder="Filter by city (Bengaluru, Pune, Mumbai...)"
          style={styles.input}
          onSubmitEditing={search}
        />
      </View>
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.scroll}
        renderItem={({ item }) => (
          <Pressable
            style={styles.card}
            onPress={() => navigation.navigate("PropertyDetail", { slug: item.slug })}
          >
            <View style={styles.cardBody}>
              <Text style={styles.cardTitle}>{item.title}</Text>
              <Text style={styles.cardMeta}>{item.locality_name}, {item.city_name}</Text>
              <Text style={styles.cardPrice}>{formatINR(item.price_inr)}</Text>
            </View>
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}

function SavedScreen({ navigation }: { navigation: any }) {
  const [saved, setSaved] = useState<PropertyItem[]>([]);
  useEffect(() => {
    apiRequest<{ saved: PropertyItem[] }>("/api/saved")
      .then((d) => setSaved(d.saved))
      .catch(() => setSaved([]));
  }, []);
  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.sectionTitle}>Saved Properties</Text>
        {saved.length === 0 ? (
          <Text style={styles.cardMeta}>Sign in and bookmark properties to compare or book.</Text>
        ) : (
          saved.map((p) => (
            <Pressable
              key={p.id}
              style={styles.card}
              onPress={() => navigation.navigate("PropertyDetail", { slug: p.slug })}
            >
              <View style={styles.cardBody}>
                <Text style={styles.cardTitle}>{p.title}</Text>
                <Text style={styles.cardPrice}>{formatINR(p.price_inr)}</Text>
              </View>
            </Pressable>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function BookingsScreen() {
  const [bookings, setBookings] = useState<Array<Record<string, any>>>([]);
  useEffect(() => {
    apiRequest<{ bookings: Array<Record<string, any>> }>("/api/bookings")
      .then((d) => setBookings(d.bookings))
      .catch(() => setBookings([]));
  }, []);
  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.sectionTitle}>My Bookings &amp; Visits</Text>
        {bookings.length === 0 ? (
          <Text style={styles.cardMeta}>No reservations yet.</Text>
        ) : (
          bookings.map((b) => (
            <View key={b.id} style={styles.card}>
              <View style={styles.cardBody}>
                <Text style={styles.eyebrow}>{b.booking_reference}</Text>
                <Text style={styles.cardTitle}>{b.property_title}</Text>
                <Text style={styles.cardMeta}>Status: {b.status}</Text>
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function ProfileScreen() {
  const [email, setEmail] = useState("aarav.sharma@demo.quickestate.in");
  const [password, setPassword] = useState("QuickEstate@2026");
  const [userName, setUserName] = useState<string | null>(null);

  useEffect(() => {
    getStoredToken().then((tok) => {
      if (tok) {
        apiRequest<{ user: { full_name: string } | null }>("/api/auth/me")
          .then((d) => setUserName(d.user?.full_name || null))
          .catch(() => {});
      }
    });
  }, []);

  async function login() {
    try {
      const res = await apiRequest<{ user: { full_name: string }; token: string }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ identifier: email, password }),
      });
      await setStoredToken(res.token);
      setUserName(res.user.full_name);
      await Notifications.requestPermissionsAsync();
      Alert.alert("Signed In", `Welcome ${res.user.full_name}`);
    } catch (e: any) {
      Alert.alert("Login Failed", e.message);
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.scroll}>
        <Text style={styles.sectionTitle}>Profile &amp; Push Alerts</Text>
        {userName ? (
          <View style={styles.card}>
            <View style={styles.cardBody}>
              <Text style={styles.cardTitle}>{userName}</Text>
              <Pressable
                style={styles.btn}
                onPress={async () => {
                  await setStoredToken(null);
                  setUserName(null);
                }}
              >
                <Text style={styles.btnText}>Sign Out</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={styles.card}>
            <View style={styles.cardBody}>
              <TextInput value={email} onChangeText={setEmail} style={styles.input} placeholder="Email" />
              <TextInput
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                style={[styles.input, { marginTop: 8 }]}
                placeholder="Password"
              />
              <Pressable style={[styles.btn, { marginTop: 12 }]} onPress={login}>
                <Text style={styles.btnText}>Sign In to QuickEstate</Text>
              </Pressable>
            </View>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

function PropertyDetailScreen({ route }: { route: any }) {
  const { slug } = route.params;
  const [prop, setProp] = useState<any>(null);

  useEffect(() => {
    apiRequest<{ property: any }>(`/api/properties/${slug}`)
      .then((d) => setProp(d.property))
      .catch(() => {});
  }, [slug]);

  async function bookNow() {
    if (!prop) return;
    try {
      const init = await apiRequest<{ gatewayOrder: { gateway: string; orderId: string }; booking: { booking_reference: string } }>(
        "/api/bookings/initiate",
        {
          method: "POST",
          body: JSON.stringify({
            propertyId: prop.id,
            agreementAccepted: true,
            dpdpConsentAccepted: true,
          }),
        }
      );
      Alert.alert(
        "Unit Locked",
        `Reference ${init.booking.booking_reference} created (${init.gatewayOrder.gateway}). Complete payment verification in Bookings.`
      );
    } catch (e: any) {
      Alert.alert("Booking Notice", e.message);
    }
  }

  if (!prop) return <ActivityIndicator style={{ marginTop: 40 }} />;

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      {prop.images?.[0]?.url ? <Image source={{ uri: prop.images[0].url }} style={styles.cardImage} /> : null}
      <Text style={styles.heroTitle}>{prop.title}</Text>
      <Text style={styles.cardMeta}>{prop.display_address}</Text>
      <Text style={styles.cardPrice}>{formatINR(prop.price_inr)}</Text>
      <Text style={{ marginTop: 12, color: "#444" }}>{prop.description}</Text>
      <Pressable style={[styles.btn, { marginTop: 20 }]} onPress={bookNow}>
        <Text style={styles.btnText}>Book Property in 5 Minutes</Text>
      </Pressable>
    </ScrollView>
  );
}

function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: "#2563EB",
        tabBarInactiveTintColor: "#78716C",
        tabBarIcon: ({ color, size }) => {
          const map: Record<string, keyof typeof Ionicons.glyphMap> = {
            Home: "home-outline",
            Explore: "compass-outline",
            Saved: "bookmark-outline",
            Bookings: "calendar-outline",
            Profile: "person-outline",
          };
          return <Ionicons name={map[route.name] || "ellipse"} size={size} color={color} />;
        },
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Explore" component={ExploreScreen} />
      <Tab.Screen name="Saved" component={SavedScreen} />
      <Tab.Screen name="Bookings" component={BookingsScreen} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
}

export default function App() {
  return (
    <NavigationContainer>
      <Stack.Navigator>
        <Stack.Screen name="Tabs" component={MainTabs} options={{ headerShown: false }} />
        <Stack.Screen name="PropertyDetail" component={PropertyDetailScreen} options={{ title: "Property Details" }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FAF9F6" },
  scroll: { padding: 16, gap: 12 },
  eyebrow: { fontSize: 11, fontWeight: "700", color: "#2563EB", letterSpacing: 1 },
  heroTitle: { fontSize: 24, fontWeight: "700", color: "#141413", marginTop: 4 },
  sectionTitle: { fontSize: 20, fontWeight: "700", color: "#141413", marginBottom: 8 },
  subtitle: { fontSize: 13, color: "#5C5B57", marginBottom: 8 },
  card: {
    backgroundColor: "#FFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E7E5E0",
    overflow: "hidden",
    marginBottom: 12,
  },
  cardImage: { width: "100%", height: 180 },
  cardBody: { padding: 14 },
  cardTitle: { fontSize: 16, fontWeight: "700", color: "#141413" },
  cardMeta: { fontSize: 12, color: "#78716C", marginTop: 4 },
  cardPrice: { fontSize: 18, fontWeight: "700", color: "#141413", marginTop: 8 },
  searchBox: { padding: 12, backgroundColor: "#FFF", borderBottomWidth: 1, borderColor: "#E7E5E0" },
  input: {
    borderWidth: 1,
    borderColor: "#D6D3D1",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: "#FFF",
  },
  btn: {
    backgroundColor: "#141413",
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
  btnText: { color: "#FFF", fontWeight: "700", fontSize: 14 },
});
